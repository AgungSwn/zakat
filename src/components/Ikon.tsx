export const IKON = {
  beras: "M12 3c3 3 5 6 5 10a5 5 0 0 1-10 0c0-4 2-7 5-10zM12 8v9",
  uang: "M3 7h18v10H3zM7 12h.01M17 12h.01M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  centang: "M5 12l4 4 10-10",
  rumah: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  orang: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21a8 8 0 0 1 16 0",
  koin: "M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zm-8 3v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6m-16 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6",
  tangan: "M7 11V6a2 2 0 1 1 4 0v5m0-1V4a2 2 0 1 1 4 0v7m0-2a2 2 0 1 1 4 0v4a8 8 0 0 1-8 8h-1a6 6 0 0 1-6-6v-2a2 2 0 1 1 4 0",
  dokumen: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  desa: "M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6",
  amil: "M12 2l3 6 6 .9-4.5 4.3 1 6.3L12 16.6 6.5 19.5l1-6.3L3 8.9 9 8z",
  chat: "M4 5h16v11H9l-5 4zM8 9.5h8M8 12.5h5",
  gir: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14.5 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z",
};

export function Ikon({ n, className = "h-5 w-5" }: { n: NamaIkon; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={IKON[n]} />
    </svg>
  );
}
export type NamaIkon = keyof typeof IKON;
