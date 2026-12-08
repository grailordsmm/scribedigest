'use client';

import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';

export default function AnalyticsError({ reset }: { reset: () => void }) {
  return <Alert variant="destructive">
    <AlertDescription><p>Analytics could not be opened.</p><Button onClick={reset}>Try Again</Button></AlertDescription>
  </Alert>;
}
