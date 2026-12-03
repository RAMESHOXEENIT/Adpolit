import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle } from "lucide-react";

export default function CheckoutCancelPage() {
  return (
    <div className="max-w-md mx-auto py-12 px-4">
      <div className="flex flex-col items-center justify-center text-center">
        <div className="h-16 w-16 rounded-full bg-amber-100 flex items-center justify-center mb-4">
          <AlertCircle className="h-8 w-8 text-amber-600" />
        </div>
        <Card className="w-full">
          <CardHeader className="text-center">
            <CardTitle>Payment Cancelled</CardTitle>
            <CardDescription>Your subscription was not activated.</CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-muted-foreground">No charges were made. You can try again anytime.</p>
            <Link href="/checkout" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">
              Try Again
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
