import { cn } from "@/lib/utils";

interface IllustrationProps {
  className?: string;
}

interface ReturnSuccessIllustrationProps extends IllustrationProps {
  damaged?: boolean;
}

interface CategoryArtworkProps extends IllustrationProps {
  category: string;
  compact?: boolean;
}

export function BorrowSuccessIllustration({ className }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 240 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Ilustrasi barang siap diambil dari loker pinjam.in"
      className={cn("h-auto w-full max-w-[236px]", className)}
    >
      <rect
        x="2"
        y="2"
        width="236"
        height="156"
        rx="20"
        fill="var(--surface-warm)"
        stroke="var(--border)"
        strokeWidth="1.5"
      />

      {/* Latar spot color bergeser tipis ala cetak editorial */}
      <ellipse cx="122" cy="130" rx="68" ry="8" fill="var(--blue-soft)" />
      <circle cx="52" cy="48" r="14" fill="var(--blue-soft)" />
      <circle cx="192" cy="108" r="10" fill="var(--status-warn-bg)" />

      {/* Garis lantai rak */}
      <path
        d="M32 130H208"
        stroke="var(--border-strong)"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Rangka loker */}
      <rect
        x="62"
        y="28"
        width="102"
        height="102"
        rx="10"
        fill="var(--surface)"
        stroke="var(--ink-primary)"
        strokeWidth="2.3"
      />
      {/* Rongga dalam loker */}
      <rect
        x="73"
        y="39"
        width="80"
        height="80"
        rx="6"
        fill="var(--blue-soft)"
        stroke="var(--ink-primary)"
        strokeWidth="1.8"
      />

      {/* Isi kampus nyata: tas perlengkapan + buku catatan + kabel */}
      <g className="illust-item-spring-out">
        {/* Buku catatan di belakang */}
        <rect
          x="104"
          y="51"
          width="36"
          height="46"
          rx="5"
          fill="var(--illust-amber)"
          fillOpacity="0.28"
          stroke="var(--ink-primary)"
          strokeWidth="2"
        />
        <path
          d="M112 61H132M112 69H127"
          stroke="var(--ink-primary)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        {/* Pouch barang utama */}
        <rect
          x="84"
          y="64"
          width="52"
          height="40"
          rx="8"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2.2"
        />
        <path
          d="M84 78H136"
          stroke="var(--ink-primary)"
          strokeWidth="1.8"
        />
        <rect
          x="86"
          y="78"
          width="48"
          height="10"
          fill="var(--illust-sky)"
          fillOpacity="0.55"
        />
        <path
          d="M101 64V58C101 55.2 103.2 53 106 53H114C116.8 53 119 55.2 119 58V64"
          stroke="var(--ink-primary)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="110" cy="83" r="2.5" fill="var(--ink-primary)" />
      </g>

      {/* Pintu loker membuka berengsel kiri dengan perspektif */}
      <g className="illust-door-open">
        <rect
          x="73"
          y="39"
          width="80"
          height="80"
          rx="6"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2.1"
        />
        <path
          d="M87 53H119M87 61H111"
          stroke="var(--ink-primary)"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M87 69H104"
          stroke="var(--border-strong)"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <rect
          x="136"
          y="71"
          width="6"
          height="16"
          rx="3"
          fill="var(--ink-primary)"
        />
      </g>

      {/* Lencana centang Royal Blue */}
      <g className="illust-badge-pop">
        <circle
          cx="166"
          cy="44"
          r="21"
          fill="var(--blue-primary)"
          stroke="var(--surface)"
          strokeWidth="3.5"
        />
        <path
          className="illust-check-draw"
          d="M156.5 44.5L163 51L175.5 38"
          stroke="var(--surface)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Goresan gerak editorial */}
      <path
        d="M42 54L50 59M38 68L48 69M182 80L192 77"
        stroke="var(--sky-accent)"
        strokeWidth="2.1"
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
      viewBox="0 0 240 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={label}
      className={cn("h-auto w-full max-w-[236px]", className)}
    >
      <rect
        x="2"
        y="2"
        width="236"
        height="156"
        rx="20"
        fill="var(--surface-warm)"
        stroke="var(--border)"
        strokeWidth="1.5"
      />
      <ellipse cx="120" cy="130" rx="68" ry="8" fill={cavityFill} />
      <path
        d="M32 130H208"
        stroke="var(--border-strong)"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Rangka loker */}
      <rect
        x="62"
        y="28"
        width="102"
        height="102"
        rx="10"
        fill="var(--surface)"
        stroke="var(--ink-primary)"
        strokeWidth="2.3"
      />
      <rect
        x="73"
        y="39"
        width="80"
        height="80"
        rx="6"
        fill={cavityFill}
        stroke="var(--ink-primary)"
        strokeWidth="1.8"
      />

      {/* Barang meluncur rapi masuk ke dalam slot */}
      <g className="illust-item-glide-in">
        <rect
          x="87"
          y="63"
          width="50"
          height="38"
          rx="7"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2.2"
        />
        <rect
          x="89"
          y="75"
          width="46"
          height="10"
          fill={bandFill}
          fillOpacity="0.55"
        />
        <path
          d="M87 75H137M104 63V58C104 55.8 105.8 54 108 54H116C118.2 54 120 55.8 120 58V63"
          stroke="var(--ink-primary)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>

      {/* Pintu menutup dengan perspektif */}
      <g className="illust-door-close">
        <rect
          x="73"
          y="39"
          width="80"
          height="80"
          rx="6"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2.1"
        />
        <path
          d="M87 55H119M87 63H111"
          stroke="var(--ink-primary)"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M87 71H104"
          stroke="var(--border-strong)"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <rect
          x="136"
          y="71"
          width="6"
          height="16"
          rx="3"
          fill="var(--ink-primary)"
        />
      </g>

      {/* Lencana status akhir */}
      <g className="illust-badge-pop">
        {damaged ? (
          <>
            <path
              d="M166 23L188 60H144L166 23Z"
              fill={badgeFill}
              stroke="var(--surface)"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path
              className="illust-check-draw"
              d="M166 36V47"
              stroke="var(--surface)"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <circle cx="166" cy="53.5" r="2.1" fill="var(--surface)" />
          </>
        ) : (
          <>
            <circle
              cx="166"
              cy="44"
              r="21"
              fill={badgeFill}
              stroke="var(--surface)"
              strokeWidth="3.5"
            />
            <path
              className="illust-check-draw"
              d="M156.5 44.5L163 51L175.5 38"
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
      viewBox="0 0 240 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Ilustrasi kotak donasi tersimpan di rak berbagi"
      className={cn("h-auto w-full max-w-[236px]", className)}
    >
      <rect
        x="2"
        y="2"
        width="236"
        height="156"
        rx="20"
        fill="var(--surface-warm)"
        stroke="var(--border)"
        strokeWidth="1.5"
      />
      <circle cx="120" cy="84" r="44" fill="var(--blue-soft)" />

      {/* Rak berbagi */}
      <rect
        x="42"
        y="112"
        width="156"
        height="11"
        rx="4"
        fill="var(--surface)"
        stroke="var(--ink-primary)"
        strokeWidth="2.2"
      />
      <path
        d="M58 123V138M182 123V138M58 129L68 123M182 129L172 123"
        stroke="var(--ink-primary)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Sinar apresiasi satu kali */}
      <g className="illust-ray-burst" strokeLinecap="round">
        <path d="M120 20V31" stroke="var(--illust-amber)" strokeWidth="2.5" />
        <path
          d="M84 31L91 40"
          stroke="var(--sky-accent)"
          strokeWidth="2.2"
        />
        <path
          d="M156 31L149 40"
          stroke="var(--sky-accent)"
          strokeWidth="2.2"
        />
        <path
          d="M64 58L74 62"
          stroke="var(--illust-amber)"
          strokeWidth="2.2"
        />
        <path
          d="M176 58L166 62"
          stroke="var(--illust-amber)"
          strokeWidth="2.2"
        />
      </g>

      {/* Kotak donasi hangat mendarat di rak */}
      <g className="illust-box-settle">
        <rect
          x="82"
          y="58"
          width="76"
          height="54"
          rx="8"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2.3"
        />
        <path
          d="M78 60C78 56.7 80.7 54 84 54H156C159.3 54 162 56.7 162 60V69H78V60Z"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2.2"
        />
        <rect
          x="112"
          y="54"
          width="16"
          height="58"
          fill="var(--illust-amber)"
          fillOpacity="0.45"
          stroke="var(--ink-primary)"
          strokeWidth="1.8"
        />
        {/* Simpul pita organik */}
        <path
          d="M120 54C114 45 103 45 104 51C105 55 113 55 120 54ZM120 54C126 45 137 45 136 51C135 55 127 55 120 54Z"
          fill="var(--illust-amber)"
          stroke="var(--ink-primary)"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
      </g>

      {/* Lencana centang biru */}
      <g className="illust-badge-pop">
        <circle
          cx="162"
          cy="54"
          r="19"
          fill="var(--blue-primary)"
          stroke="var(--surface)"
          strokeWidth="3.5"
        />
        <path
          className="illust-check-draw"
          d="M153.5 54.5L159.2 60L170.5 48.5"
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
      viewBox="0 0 220 144"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Ilustrasi pencarian barang tidak ditemukan"
      className={cn("h-auto w-full max-w-[208px]", className)}
    >
      <rect
        x="2"
        y="2"
        width="216"
        height="140"
        rx="20"
        fill="var(--surface-warm)"
        stroke="var(--border)"
        strokeWidth="1.5"
      />
      <circle cx="110" cy="68" r="38" fill="var(--blue-soft)" />

      {/* Rak kosong */}
      <rect
        x="44"
        y="100"
        width="132"
        height="9"
        rx="3.5"
        fill="var(--surface)"
        stroke="var(--ink-primary)"
        strokeWidth="1.9"
      />
      <rect
        x="58"
        y="66"
        width="34"
        height="34"
        rx="6"
        stroke="var(--border-strong)"
        strokeWidth="1.9"
        strokeDasharray="4 4"
      />
      <rect
        x="128"
        y="58"
        width="34"
        height="42"
        rx="6"
        stroke="var(--border-strong)"
        strokeWidth="1.9"
        strokeDasharray="4 4"
      />

      {/* Kaca pembesar menyapu satu kali */}
      <g className="illust-lens-sweep">
        <path
          d="M128 80L150 102"
          stroke="var(--ink-primary)"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path
          d="M128 80L150 102"
          stroke="var(--illust-amber)"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <circle
          cx="106"
          cy="58"
          r="27"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2.5"
        />
        <circle
          cx="106"
          cy="58"
          r="20"
          fill="var(--blue-soft)"
          stroke="var(--blue-soft-border)"
          strokeWidth="1.6"
        />
        <path
          d="M95 52C98 47.5 102 45.5 107 45.5"
          stroke="var(--surface)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M99 64L114 53"
          stroke="var(--sky-accent)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="2 5"
        />
      </g>
    </svg>
  );
}

export function EmptyCatalogIllustration({ className }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 220 144"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Ilustrasi rak kampus kosong menunggu donasi barang"
      className={cn("h-auto w-full max-w-[208px]", className)}
    >
      <rect
        x="2"
        y="2"
        width="216"
        height="140"
        rx="20"
        fill="var(--surface-warm)"
        stroke="var(--border)"
        strokeWidth="1.5"
      />
      <circle cx="110" cy="72" r="42" fill="var(--blue-soft)" />

      {/* Rak dua tingkat */}
      <g className="illust-soft-settle">
        <path
          d="M54 34V118M166 34V118"
          stroke="var(--ink-primary)"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        <rect
          x="48"
          y="64"
          width="124"
          height="8"
          rx="3"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2"
        />
        <rect
          x="48"
          y="108"
          width="124"
          height="8"
          rx="3"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2"
        />

        {/* Slot siap diisi di rak atas */}
        <rect
          x="84"
          y="34"
          width="52"
          height="30"
          rx="7"
          fill="var(--surface)"
          stroke="var(--blue-primary)"
          strokeWidth="2"
          strokeDasharray="4 4"
        />
        <path
          d="M110 43V55M104 49H116"
          stroke="var(--blue-primary)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Siluet payung/kotak di rak bawah */}
        <rect
          x="66"
          y="82"
          width="36"
          height="26"
          rx="5"
          fill="var(--illust-amber)"
          fillOpacity="0.25"
          stroke="var(--ink-primary)"
          strokeWidth="1.9"
        />
        <rect
          x="114"
          y="88"
          width="40"
          height="20"
          rx="5"
          fill="var(--surface)"
          stroke="var(--border-strong)"
          strokeWidth="1.8"
          strokeDasharray="3 3"
        />
      </g>
    </svg>
  );
}

export function EmptyLoansIllustration({ className }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 220 144"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Ilustrasi tidak ada pinjaman aktif saat ini"
      className={cn("h-auto w-full max-w-[208px]", className)}
    >
      <rect
        x="2"
        y="2"
        width="216"
        height="140"
        rx="20"
        fill="var(--surface-warm)"
        stroke="var(--border)"
        strokeWidth="1.5"
      />
      <circle cx="110" cy="72" r="42" fill="var(--status-ok-bg)" />

      <g className="illust-soft-settle">
        {/* Dua pintu loker rapi terkunci */}
        <rect
          x="56"
          y="34"
          width="108"
          height="82"
          rx="10"
          fill="var(--surface)"
          stroke="var(--ink-primary)"
          strokeWidth="2.2"
        />
        <path
          d="M110 34V116"
          stroke="var(--ink-primary)"
          strokeWidth="2"
        />
        <path
          d="M68 48H94M68 55H88M122 48H148M122 55H142"
          stroke="var(--border-strong)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="99" cy="78" r="3" fill="var(--ink-primary)" />
        <circle cx="121" cy="78" r="3" fill="var(--ink-primary)" />

        {/* Lencana beres hijau */}
        <circle
          cx="158"
          cy="42"
          r="17"
          fill="var(--status-ok-text)"
          stroke="var(--surface)"
          strokeWidth="3"
        />
        <path
          d="M150.5 42.5L155.5 47.5L165.5 37"
          stroke="var(--surface)"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

export function AuthBrandMark({ className }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("size-12 shrink-0", className)}
    >
      <rect
        x="2"
        y="2"
        width="44"
        height="44"
        rx="14"
        fill="var(--blue-soft)"
        stroke="var(--blue-soft-border)"
        strokeWidth="1.5"
      />
      <rect
        x="11"
        y="11"
        width="26"
        height="26"
        rx="6"
        fill="var(--surface)"
        stroke="var(--blue-primary)"
        strokeWidth="2.1"
      />
      <path
        d="M11 22H37M24 22V37"
        stroke="var(--blue-primary)"
        strokeWidth="1.9"
      />
      <rect
        x="15.5"
        y="15"
        width="10"
        height="3.2"
        rx="1.6"
        fill="var(--blue-primary)"
      />
      <circle cx="31.5" cy="16.6" r="1.8" fill="var(--illust-amber)" />
      <circle cx="18" cy="29.5" r="2.1" fill="var(--sky-accent)" />
      <path
        d="M28.2 29.5L30.2 31.5L33.8 27.6"
        stroke="var(--blue-primary)"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CategoryArtwork({
  category,
  compact = false,
  className,
}: CategoryArtworkProps) {
  const normalized = category.toLowerCase();
  const isElectronics =
    normalized.includes("elektronik") || normalized.includes("kabel");
  const isStationery =
    normalized.includes("alat tulis") || normalized.includes("kuliah");
  const isDaily =
    normalized.includes("harian") || normalized.includes("hujan");

  const spotBg = isElectronics
    ? "var(--blue-soft)"
    : isStationery
      ? "var(--status-warn-bg)"
      : isDaily
        ? "var(--status-ok-bg)"
        : "var(--surface-subtle)";

  const spotAccent = isElectronics
    ? "var(--illust-sky)"
    : isStationery
      ? "var(--illust-amber)"
      : isDaily
        ? "var(--sky-accent)"
        : "var(--blue-soft-border)";

  return (
    <div
      role="img"
      aria-label={`Ilustrasi kategori ${category}`}
      className={cn(
        "relative flex size-full flex-col items-center justify-center overflow-hidden bg-surface-warm",
        className,
      )}
    >
      <svg
        viewBox="0 0 120 90"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={cn(
          "h-auto",
          compact ? "w-11" : "w-24 sm:w-28",
        )}
      >
        <circle cx="62" cy="46" r="28" fill={spotBg} />
        <circle cx="84" cy="28" r="7" fill={spotAccent} fillOpacity="0.32" />

        {isElectronics ? (
          <>
            {/* Kabel & konektor USB-C */}
            <path
              d="M46 22V32M62 22V32"
              stroke="var(--ink-primary)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <rect
              x="40"
              y="32"
              width="28"
              height="20"
              rx="6"
              fill="var(--surface)"
              stroke="var(--ink-primary)"
              strokeWidth="2.3"
            />
            <rect
              x="46"
              y="38"
              width="16"
              height="7"
              rx="2.5"
              fill="var(--illust-sky)"
              fillOpacity="0.55"
            />
            <path
              d="M54 52V60C54 66 59 70 66 70H78C83 70 86 66.5 86 62C86 57.5 82.5 54 78 54H74"
              stroke="var(--ink-primary)"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          </>
        ) : isStationery ? (
          <>
            {/* Buku catatan & pensil */}
            <rect
              x="36"
              y="24"
              width="36"
              height="44"
              rx="6"
              fill="var(--surface)"
              stroke="var(--ink-primary)"
              strokeWidth="2.2"
            />
            <path
              d="M45 36H63M45 45H60M45 54H55"
              stroke="var(--ink-secondary)"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M78 24L88 34L66 56L54 59L57 47L78 24Z"
              fill="var(--illust-amber)"
              fillOpacity="0.45"
              stroke="var(--ink-primary)"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          </>
        ) : isDaily ? (
          <>
            {/* Payung lipat ringkas */}
            <path
              d="M32 46C34 30 46 20 60 20C74 20 86 30 88 46H32Z"
              fill="var(--surface)"
              stroke="var(--ink-primary)"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <path
              d="M47 46C48 33 53 23 60 20C67 23 72 33 73 46"
              fill="var(--illust-sky)"
              fillOpacity="0.35"
              stroke="var(--ink-primary)"
              strokeWidth="1.8"
            />
            <path
              d="M60 20V16M60 46V64C60 68.5 63.5 72 68 72C72 72 75 69 75 65"
              stroke="var(--ink-primary)"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            {/* Kotak perlengkapan serbaguna */}
            <rect
              x="36"
              y="32"
              width="48"
              height="36"
              rx="8"
              fill="var(--surface)"
              stroke="var(--ink-primary)"
              strokeWidth="2.3"
            />
            <path
              d="M36 45H84"
              stroke="var(--ink-primary)"
              strokeWidth="2"
            />
            <rect
              x="54"
              y="41"
              width="12"
              height="8"
              rx="2.5"
              fill="var(--blue-soft)"
              stroke="var(--ink-primary)"
              strokeWidth="1.9"
            />
            <path
              d="M50 32V26C50 23.5 52 22 54.5 22H65.5C68 22 70 23.5 70 26V32"
              stroke="var(--ink-primary)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </>
        )}
      </svg>
    </div>
  );
}
