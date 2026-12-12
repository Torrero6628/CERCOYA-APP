import Link from "next/link";

export default function LegalFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white px-5 py-5 text-sm text-slate-600">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3">
        <span>© {new Date().getFullYear()} TAXIYA</span>
        <nav className="flex flex-wrap gap-5" aria-label="Información legal">
          <Link href="/legal/privacy" className="hover:text-taxiya-red">Privacidad</Link>
          <Link href="/legal/terms" className="hover:text-taxiya-red">Condiciones de uso</Link>
        </nav>
      </div>
    </footer>
  );
}
