import { cn } from "@/lib/utils";

interface IllustrationProps {
  className?: string;
}

interface ReturnSuccessIllustrationProps extends IllustrationProps {
  damaged?: boolean;
}

export function BorrowSuccessIllustration({ className }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 220 150"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Ilustrasi barang siap diambil dari loker pinjam.in"
      className={cn("h-auto w-full max-w-[220px]", className)}
    >
      <rect
        x="2"
        y="2"
        width="216"
        height="146"
        rx="16"
        fill="var(--surface-warm)"
        stroke="var(--border)"
        strokeWidth="1.5"
      />
      <line
        x1="28"
        y1="122"
        x2="192"
        y2="122"
        stroke="var(--border-strong)"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Rangka loker */}
      <rect
        x="58"
        y="28"
        width="96"
        height="94"
        rx="8"
        fill="var(--surface)"
        stroke="var(--ink-primary)"
        strokeWidth="2.4"
      />
      <rect
        x="68"
        y="38"
        width="76"
        height="74"
        rx="4"
        fill="var(--blue-soft)"
        stroke="var(--ink-primary)"
        strokeWidth="1.8"
      />

      {/* Barang keluar dari slot dengan pegas ringan */}
      <g className="illust-item-spring-out">
        <rect
          x="84"
          y="58"
          width="48"
          height="40"
          rx="6"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2.2"
        />
        <rect
          x="84"
          y="69"
          width="48"
          height="10"
          fill="var(--illust-sky)"
          stroke="var(--ink-primary)"
          strokeWidth="1.5"
        />
        <path
          d="M101 58V52C101 49.5 103 48 105.5 48H110.5C113 48 115 49.5 115 52V58"
          stroke="var(--ink-primary)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>

      {/* Pintu loker berengsel kiri */}
      <g className="illust-door-open">
        <rect
          x="68"
          y="38"
          width="76"
          height="74"
          rx="4"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2"
        />
        <line
          x1="82"
          y1="52"
          x2="112"
          y2="52"
          stroke="var(--ink-primary)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <line
          x1="82"
          y1="60"
          x2="104"
          y2="60"
          stroke="var(--border-strong)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="131" cy="76" r="3.5" fill="var(--ink-primary)" />
      </g>

      {/* Lencana centang biru */}
      <g className="illust-badge-pop">
        <circle
          cx="154"
          cy="44"
          r="20"
          fill="var(--blue-primary)"
          stroke="var(--surface)"
          strokeWidth="3"
        />
        <path
          className="illust-check-draw"
          d="M145 44.5L151.2 50.5L163 38.5"
          stroke="var(--surface)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Aksen tinta kecil di sudut */}
      <path
        d="M42 54L49 59M39 67L47 68"
        stroke="var(--sky-accent)"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ReturnSuccessIllustration({
  damaged = false,
  className,
}: ReturnSuccessIllustrationProps) {
  const cavityFill = damaged ? "var(--status-warn-bg)" : "var(--status-ok-bg)";
  const badgeFill = damaged
    ? "var(--status-warn-text)"
    : "var(--status-ok-text)";
  const bandFill = damaged ? "var(--illust-amber)" : "var(--illust-sky)";
  const label = damaged
    ? "Ilustrasi barang masuk slot karantina untuk diperiksa PIC"
    : "Ilustrasi barang kembali ke loker dengan baik";

  return (
    <svg
      viewBox="0 0 220 150"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={label}
      className={cn("h-auto w-full max-w-[220px]", className)}
    >
      <rect
        x="2"
        y="2"
        width="216"
        height="146"
        rx="16"
        fill="var(--surface-warm)"
        stroke="var(--border)"
        strokeWidth="1.5"
      />
      <line
        x1="28"
        y1="122"
        x2="192"
        y2="122"
        stroke="var(--border-strong)"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Rangka loker */}
      <rect
        x="58"
        y="28"
        width="96"
        height="94"
        rx="8"
        fill="var(--surface)"
        stroke="var(--ink-primary)"
        strokeWidth="2.4"
      />
      <rect
        x="68"
        y="38"
        width="76"
        height="74"
        rx="4"
        fill={cavityFill}
        stroke="var(--ink-primary)"
        strokeWidth="1.8"
      />

      {/* Barang meluncur masuk ke slot */}
      <g className="illust-item-glide-in">
        <rect
          x="84"
          y="60"
          width="44"
          height="36"
          rx="5"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2.2"
        />
        <rect
          x="84"
          y="71"
          width="44"
          height="9"
          fill={bandFill}
          stroke="var(--ink-primary)"
          strokeWidth="1.4"
        />
      </g>

      {/* Pintu loker menutup */}
      <g className="illust-door-close">
        <rect
          x="68"
          y="38"
          width="76"
          height="74"
          rx="4"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2"
        />
        <line
          x1="82"
          y1="54"
          x2="112"
          y2="54"
          stroke="var(--ink-primary)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <line
          x1="82"
          y1="62"
          x2="104"
          y2="62"
          stroke="var(--border-strong)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="131" cy="76" r="3.5" fill="var(--ink-primary)" />
      </g>

      {/* Lencana status akhir: centang hijau atau peringatan amber */}
      <g className="illust-badge-pop">
        {damaged ? (
          <>
            <path
              d="M154 24L174 58H134L154 24Z"
              fill={badgeFill}
              stroke="var(--surface)"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path
              className="illust-check-draw"
              d="M154 36V46"
              stroke="var(--surface)"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <circle cx="154" cy="52" r="2" fill="var(--surface)" />
          </>
        ) : (
          <>
            <circle
              cx="154"
              cy="44"
              r="20"
              fill={badgeFill}
              stroke="var(--surface)"
              strokeWidth="3"
            />
            <path
              className="illust-check-draw"
              d="M145 44.5L151.2 50.5L163 38.5"
              stroke="var(--surface)"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </g>
    </svg>
  );
}

export function DonateSuccessIllustration({ className }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 220 150"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Ilustrasi kotak donasi tersimpan di rak berbagi"
      className={cn("h-auto w-full max-w-[220px]", className)}
    >
      <rect
        x="2"
        y="2"
        width="216"
        height="146"
        rx="16"
        fill="var(--surface-warm)"
        stroke="var(--border)"
        strokeWidth="1.5"
      />

      {/* Rak berbagi */}
      <rect
        x="40"
        y="104"
        width="140"
        height="10"
        rx="3"
        fill="var(--blue-soft)"
        stroke="var(--ink-primary)"
        strokeWidth="2.2"
      />
      <line
        x1="54"
        y1="114"
        x2="54"
        y2="128"
        stroke="var(--ink-primary)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <line
        x1="166"
        y1="114"
        x2="166"
        y2="128"
        stroke="var(--ink-primary)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />

      {/* 5 garis sinar apresiasi satu kali */}
      <g className="illust-ray-burst" strokeLinecap="round">
        <line
          x1="110"
          y1="20"
          x2="110"
          y2="31"
          stroke="var(--illust-amber)"
          strokeWidth="2.4"
        />
        <line
          x1="76"
          y1="30"
          x2="83"
          y2="39"
          stroke="var(--sky-accent)"
          strokeWidth="2.2"
        />
        <line
          x1="144"
          y1="30"
          x2="137"
          y2="39"
          stroke="var(--sky-accent)"
          strokeWidth="2.2"
        />
        <line
          x1="58"
          y1="56"
          x2="68"
          y2="60"
          stroke="var(--illust-amber)"
          strokeWidth="2.2"
        />
        <line
          x1="162"
          y1="56"
          x2="152"
          y2="60"
          stroke="var(--illust-amber)"
          strokeWidth="2.2"
        />
      </g>

      {/* Kotak donasi mendarat di rak */}
      <g className="illust-box-settle">
        <rect
          x="74"
          y="54"
          width="72"
          height="50"
          rx="6"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2.4"
        />
        <path
          d="M74 68H146"
          stroke="var(--ink-primary)"
          strokeWidth="2"
        />
        <rect
          x="103"
          y="54"
          width="14"
          height="28"
          fill="var(--illust-amber)"
          stroke="var(--ink-primary)"
          strokeWidth="1.6"
        />
        <line
          x1="84"
          y1="91"
          x2="112"
          y2="91"
          stroke="var(--blue-soft-border)"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>

      {/* Lencana centang biru */}
      <g className="illust-badge-pop">
        <circle
          cx="148"
          cy="52"
          r="18"
          fill="var(--blue-primary)"
          stroke="var(--surface)"
          strokeWidth="3"
        />
        <path
          className="illust-check-draw"
          d="M140 52.5L145.6 58L156 47"
          stroke="var(--surface)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

export function EmptySearchIllustration({ className }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 220 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Ilustrasi pencarian barang tidak ditemukan"
      className={cn("h-auto w-full max-w-[200px]", className)}
    >
      <rect
        x="2"
        y="2"
        width="216"
        height="136"
        rx="16"
        fill="var(--surface-warm)"
        stroke="var(--border)"
        strokeWidth="1.5"
      />

      {/* Rak kosong */}
      <rect
        x="48"
        y="94"
        width="124"
        height="8"
        rx="3"
        fill="var(--surface-subtle)"
        stroke="var(--border-strong)"
        strokeWidth="1.8"
      />
      <rect
        x="62"
        y="62"
        width="34"
        height="32"
        rx="4"
        stroke="var(--border-strong)"
        strokeWidth="1.8"
        strokeDasharray="4 4"
      />
      <rect
        x="124"
        y="54"
        width="34"
        height="40"
        rx="4"
        stroke="var(--border-strong)"
        strokeWidth="1.8"
        strokeDasharray="4 4"
      />

      {/* Kaca pembesar menyapu satu kali */}
      <g className="illust-lens-sweep">
        <path
          d="M126 78L146 98"
          stroke="var(--ink-primary)"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <path
          d="M126 78L146 98"
          stroke="var(--illust-amber)"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle
          cx="106"
          cy="58"
          r="26"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2.6"
        />
        <circle
          cx="106"
          cy="58"
          r="19"
          fill="var(--blue-soft)"
          stroke="var(--blue-soft-border)"
          strokeWidth="1.5"
        />
        <path
          d="M96 52C98 48 102 46 106 46"
          stroke="var(--surface)"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M99 63L113 53"
          stroke="var(--sky-accent)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="2 5"
        />
      </g>
    </svg>
  );
}
