"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function StatusRefresh() {
  const router = useRouter();

  useEffect(() => {
    let remaining = 10;
    const timer = window.setInterval(() => {
      router.refresh();
      if (--remaining === 0) window.clearInterval(timer);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [router]);

  return <button className="booking-secondary" type="button" onClick={() => router.refresh()}>Status vernieuwen</button>;
}
