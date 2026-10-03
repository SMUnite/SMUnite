import { useState, useEffect } from 'react';

/**
 * useCountdown(targetDate)
 * Returns { days, hours, minutes, seconds, total, expired }
 * where `total` is the remaining milliseconds and `expired` is true when done.
 * Updates every second. Returns null values when targetDate is falsy.
 */
export default function useCountdown(targetDate) {
  const calcRemaining = () => {
    if (!targetDate) return null;
    const diff = new Date(targetDate).getTime() - Date.now();
    if (diff <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, total: 0, expired: true };
    return {
      days:    Math.floor(diff / (1000 * 60 * 60 * 24)),
      hours:   Math.floor((diff / (1000 * 60 * 60)) % 24),
      minutes: Math.floor((diff / (1000 * 60)) % 60),
      seconds: Math.floor((diff / 1000) % 60),
      total:   diff,
      expired: false,
    };
  };

  const [remaining, setRemaining] = useState(calcRemaining);

  useEffect(() => {
    if (!targetDate) { setRemaining(null); return; }
    setRemaining(calcRemaining());
    const id = setInterval(() => setRemaining(calcRemaining()), 1000);
    return () => clearInterval(id);
  }, [targetDate]);

  return remaining;
}
