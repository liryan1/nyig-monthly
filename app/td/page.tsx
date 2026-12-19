import { TdForm } from "@/components/TdForm";
import { Button } from "@/components/ui/button";
import { TrophyIcon } from "lucide-react";
import Link from "next/link";

function TdHome() {
  return (
    <div className="container mx-auto pt-6">
      <div className="flex items-center justify-center gap-4 mb-4">
        <h1 className="text-3xl font-semibold">Tournament Director</h1>
        <Button variant="outline" size="sm" asChild>
          <Link href="/td/championship">
            <TrophyIcon />
            Championship
          </Link>
        </Button>
      </div>
      <TdForm />
    </div>
  );
}

export default TdHome;
