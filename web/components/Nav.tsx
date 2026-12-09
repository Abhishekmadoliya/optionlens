'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { auth } from '@/lib/api';

export default function Nav() {
  const router = useRouter();
  const [authed, setAuthed] = useState(false);
  useEffect(() => setAuthed(!!auth.get()), []);
  return (
    <header className="nav">
      <Link href="/" className="brand">
        OptionLens
      </Link>
      {authed && (
        <button
          className="link"
          onClick={() => {
            auth.clear();
            router.replace('/login');
          }}
        >
          Log out
        </button>
      )}
    </header>
  );
}
