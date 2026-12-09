'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { auth } from './api';

/** Redirects to /login when there is no token. Returns true once it is safe to render. */
export function useRequireAuth(): boolean {
  const router = useRouter();
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!auth.get()) router.replace('/login');
    else setOk(true);
  }, [router]);
  return ok;
}
