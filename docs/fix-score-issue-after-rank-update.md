I have investigated the codebase and identified how participants and scores are currently structured. 

Currently, a `Participant` is uniquely identified by their `agaId`. When a user's rank changes, `publish-standings/route.ts` updates the `rankInt` on their single `Participant` record. The leaderboard (`leaderboard/route.ts`) then places *all* of their historical scores into whichever division their *newest* rank dictates.

To achieve the desired behavior where a new entry is created if the rank puts them in a different division, we have two main approaches:

### Option 1: Dynamic Leaderboard Splitting via Historical Ranks (Recommended)
Instead of duplicating the "person" in the database, we record the rank they had *at the time of the event*. We then update the leaderboard to group a person's scores by the division they were in for each event.

**Steps:**
1. **Schema Update:** Add `rankInt Int?` to the `Score` model.
2. **Publish Standings Update:** Modify `app/api/td/publish-standings/route.ts` to save the player's `rankInt` into the `Score` record when upserting.
3. **Leaderboard API Update:** Modify `app/api/leaderboard/route.ts` to use `score.rankInt` (falling back to `participant.rankInt` for older data) to determine the division for each score. Group scores by a combination of `${agaId}-${divisionLabel}` instead of just `agaId`.

**Pros:**
*   **Clean Data Model:** Keeps `Participant` accurately representing a unique person (`agaId` remains `@unique`).
*   **Zero-Downtime Migration:** By falling back to `Participant.rankInt` if `Score.rankInt` is missing, older data works automatically without a complex database migration script.
*   **Historical Accuracy:** We explicitly track what rank a player was at each specific event.

**Cons:**
*   Slightly changes the grouping logic in the API, but it's isolated to the leaderboard generation.

### Option 2: Multiple `Participant` Records per AGA ID
We change the database so that a `Participant` represents a "Player in a Division for a Season" rather than just a "Player".

**Steps:**
1. **Schema Update:** Remove `@unique` from `agaId` on `Participant`. Add `division` and `seasonId` fields. Add a compound unique constraint `@@unique([agaId, seasonId, division])`.
2. **Foreign Key Update:** Change the `Score` model to relate to `Participant` via `participantId` (ObjectId) instead of `agaId`, because `agaId` is no longer unique.
3. **Publish Standings Update:** Modify `publish-standings/route.ts` to fetch the Season's rules, calculate the division, and upsert the `Participant` using the new compound key.
4. **Data Migration Script:** Write and run a script to update all existing data to the new schema (resolving the broken foreign keys).

**Pros:**
*   Literally creates a "new entry" in the database for each division.

**Cons:**
*   **High Risk:** Requires a complex database migration that changes foreign keys from Strings to ObjectIds.
*   **Data Duplication:** The same person will have multiple `Participant` rows with duplicated names, etc.
*   Requires the publish script to query and process season rules before saving.

---

### Conclusion
**I strongly propose moving forward with Option 1.** It is much safer, requires no destructive data migrations, perfectly satisfies the requirement of creating a "new entry" on the leaderboard when divisions change, and improves the historical accuracy of the data.

Would you like me to proceed with implementing Option 1?
