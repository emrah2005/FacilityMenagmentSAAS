import type { ReactNode } from "react";

// Small pictures that open in full size on their own page.
export function PhotoGrid({
  photos,
}: {
  photos: { id: string; href: string; label: string; details: ReactNode }[];
}) {
  if (photos.length === 0) return null;
  return (
    <ul className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
      {photos.map(({ id, href, label, details }) => (
        <li key={id} className="min-w-0">
          <a href={href} target="_blank" rel="noreferrer" className="block">
            {/* eslint-disable-next-line @next/next/no-img-element -- private, must not enter the image cache */}
            <img
              src={href}
              alt={label}
              loading="lazy"
              className="aspect-square w-full rounded-control border border-line bg-canvas object-cover"
            />
          </a>
          <div className="mt-1.5 text-xs text-muted">{details}</div>
        </li>
      ))}
    </ul>
  );
}
