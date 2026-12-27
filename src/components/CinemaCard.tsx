import { Clapperboard, Crown, Film, Music, Sparkles } from 'lucide-react';
import { CATEGORY_META, type CardCategory, type PersonalityCard } from '../types/game';

interface CinemaCardProps {
  card: PersonalityCard;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  shaking?: boolean;
  slamming?: boolean;
  pending?: boolean;
  disabled?: boolean;
  isNewDraw?: boolean;
  onClick?: () => void;
  className?: string;
}

export function CategoryIcon({
  category,
  className = 'w-4 h-4',
}: {
  category: CardCategory;
  className?: string;
}) {
  switch (category) {
    case 'hero':
      return <Crown className={className} />;
    case 'heroine':
      return <Sparkles className={className} />;
    case 'director':
      return <Clapperboard className={className} />;
    case 'music_director':
      return <Music className={className} />;
    case 'producer':
      return <Film className={className} />;
  }
}

const SIZE_CLASSES: Record<
  NonNullable<CinemaCardProps['size']>,
  {
    root: string;
    padding: string;
    nameText: string;
    badgeText: string;
    cornerIcon: string;
    perfWidth: string;
  }
> = {
  xs: {
    root: 'w-[76px] h-[108px] rounded-xl',
    padding: 'p-2',
    nameText: 'text-[11px] leading-[1.15]',
    badgeText: 'text-[7px] px-1 py-0.5',
    cornerIcon: 'w-2.5 h-2.5',
    perfWidth: 'w-1',
  },
  sm: {
    root: 'w-[106px] h-[148px] rounded-xl',
    padding: 'p-2.5',
    nameText: 'text-sm leading-[1.12]',
    badgeText: 'text-[8px] px-1.5 py-0.5',
    cornerIcon: 'w-3 h-3',
    perfWidth: 'w-1.5',
  },
  md: {
    root: 'w-[122px] h-[170px] sm:w-[136px] sm:h-[188px] rounded-2xl',
    padding: 'p-3',
    nameText: 'text-[15px] sm:text-[17px] leading-[1.12]',
    badgeText: 'text-[9px] px-2 py-0.5',
    cornerIcon: 'w-3 h-3',
    perfWidth: 'w-1.5',
  },
  lg: {
    root: 'w-[158px] h-[220px] sm:w-[180px] sm:h-[252px] rounded-2xl',
    padding: 'p-4',
    nameText: 'text-xl sm:text-2xl leading-[1.08]',
    badgeText: 'text-[10px] px-2.5 py-0.5',
    cornerIcon: 'w-3.5 h-3.5',
    perfWidth: 'w-2',
  },
};

/**
 * Clean, name-first TFI Banisa card — NO movie hints, NO signature films, NO match glows.
 */
export function CinemaCard({
  card,
  size = 'md',
  selected = false,
  shaking = false,
  slamming = false,
  pending = false,
  disabled = false,
  isNewDraw = false,
  onClick,
  className = '',
}: CinemaCardProps) {
  const meta = CATEGORY_META[card.category];
  const s = SIZE_CLASSES[size];
  const interactive = Boolean(onClick) && !disabled;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || !onClick}
      aria-label={`${card.name}, ${meta.label}`}
      className={[
        'group relative flex-shrink-0 select-none overflow-hidden text-left border-2 transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300',
        `bg-gradient-to-br ${meta.gradient}`,
        pending
          ? 'border-dashed border-amber-200 ring-2 ring-amber-300/70 shadow-[0_0_26px_rgba(245,196,81,0.5)]'
          : meta.borderColor,
        s.root,
        selected ? '-translate-y-4 scale-105 ring-2 ring-amber-200 shadow-[0_20px_40px_rgba(0,0,0,0.65)] z-20' : '',
        interactive
          ? 'cursor-pointer hover:-translate-y-2.5 hover:scale-[1.03] hover:shadow-2xl active:scale-[0.98]'
          : disabled
            ? 'cursor-not-allowed opacity-85'
            : 'cursor-default',
        shaking ? 'animate-shake-no ring-2 ring-red-400' : '',
        slamming ? 'animate-card-slam' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_25%_12%,rgba(255,255,255,0.22),transparent_52%)]" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

      <div className={`pointer-events-none absolute left-0.5 top-3 bottom-3 ${s.perfWidth} film-perforations opacity-70`} />
      <div className={`pointer-events-none absolute right-0.5 top-3 bottom-3 ${s.perfWidth} film-perforations opacity-70`} />

      <div className="pointer-events-none absolute inset-[5px] rounded-[11px] border border-amber-200/25" />

      {isNewDraw && (
        <div className="absolute -top-0.5 right-2 z-20 rounded-b-lg bg-emerald-300 px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-wider text-emerald-950 shadow-md">
          NEW
        </div>
      )}

      <div className={`relative z-10 flex h-full w-full flex-col justify-between ${s.padding}`}>
        <div className="flex items-center justify-between gap-1">
          <span
            className={`inline-flex items-center gap-1 rounded-full font-extrabold uppercase tracking-wider shadow-sm ${meta.badgeBg} ${meta.badgeText} ${s.badgeText}`}
          >
            <CategoryIcon category={card.category} className={s.cornerIcon} />
            <span className={size === 'xs' ? 'sr-only' : ''}>{meta.shortLabel}</span>
          </span>
          <span className="font-mono text-[9px] font-bold text-amber-100/70">
            #{String(card.number).padStart(2, '0')}
          </span>
        </div>

        <div className="my-auto flex flex-col items-center justify-center px-1 text-center">
          <span className={`font-black tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] ${s.nameText}`}>
            {size === 'xs' ? card.shortName : card.name}
          </span>
        </div>

        <div className="flex items-center justify-center gap-1.5">
          <span className="h-px w-4 bg-amber-200/40" />
          <span className="font-display text-[10px] tracking-[0.18em] text-amber-200/65">
            TFI
          </span>
          <span className="h-px w-4 bg-amber-200/40" />
        </div>
      </div>
    </button>
  );
}

export function CinemaCardBack({
  size = 'md',
  count,
  clickable = false,
  onClick,
  className = '',
}: {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  count?: number;
  clickable?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const s = SIZE_CLASSES[size];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!clickable || !onClick}
      aria-label={count !== undefined ? `Draw deck (${count} cards left)` : 'Card back'}
      className={[
        'relative flex-shrink-0 overflow-hidden border-2 border-amber-400/75 card-back-pattern transition-all duration-200 shadow-xl',
        s.root,
        clickable ? 'cursor-pointer hover:-translate-y-1.5 hover:border-amber-200 active:scale-95' : 'cursor-default',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="pointer-events-none absolute inset-[5px] rounded-[11px] border border-amber-300/40" />
      <div className="pointer-events-none absolute left-0.5 top-3 bottom-3 w-1.5 film-perforations opacity-70" />
      <div className="pointer-events-none absolute right-0.5 top-3 bottom-3 w-1.5 film-perforations opacity-70" />

      <div className="relative z-10 flex h-full w-full flex-col items-center justify-center p-2 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-amber-300/70 bg-black/45 shadow-lg">
          <Film className="h-5 w-5 text-amber-300" />
        </div>
        <span className="mt-2 font-display text-xl tracking-[0.14em] text-gold-foil leading-none">
          TFI
        </span>
        <span className="font-cinema text-[8px] font-bold uppercase tracking-[0.26em] text-amber-200/80">
          Banisa
        </span>
        {count !== undefined && (
          <span className="mt-2 rounded-full border border-amber-300/45 bg-black/65 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
            {count} LEFT
          </span>
        )}
      </div>
    </button>
  );
}
