import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle2 } from "lucide-react";

export default function CheckoutSuccessPage() {
  return (
    <div className="max-w-md mx-auto py-12 px-4">
      <div className="flex flex-col items-center justify-center text-center">
        <div className="h-16 w-16 rounded-full bg-emerald-100 flex items-center justify-center mb-4">
          <CheckCircle2 className="h-8 w-8 text-emerald-600" />
        </div>
        <Card className="w-full">
          <CardHeader className="text-center">
            <CardTitle>Payment Successful</CardTitle>
            <CardDescription>Your subscription has been activated.</CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-muted-foreground">Thank you for subscribing. You can now access all Pro features.</p>
            <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">
              Go to Dashboard
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
