'use client';
import { useI18n } from '@/lib/i18n/I18n';

import { useState, type KeyboardEvent } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useProgress } from '@/hooks/useProgress';
import { useActivityData } from '@/hooks/useActivityData';
import NeoCard from '@/components/ui/NeoCard';
import NeoButton from '@/components/ui/NeoButton';
import ActivityAvailability from '@/components/progress/ActivityAvailability';
import dynamic from 'next/dynamic';
import { Icon } from '@/components/progress/ProgressIcon';
import { recordedBoardPieces } from '@/lib/progress/recordedBoardPieces';
// B15: sample-data design previews are development-only; production shows recorded data only.
const DesignPreviews = process.env.NODE_ENV === 'production' ? null : dynamic(() => import('@/components/progress/DesignPreviews'), { ssr: false });

function activateWithKeyboard(event: KeyboardEvent<HTMLElement>) {
  if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    event.currentTarget.click();
  }
}






export default function ProgressPage() {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  const { state: progress, retry } = useProgress(loading ? undefined : user?.uid);
  // B15: piece/milestone totals come from the activity ledger (same live source as the recorded board), not the legacy total.
  const activity = useActivityData(loading ? undefined : user?.uid);
  const [jigsawExpanded, setJigsawExpanded] = useState(false);
  const [hoveredStat, setHoveredStat] = useState<string | null>(null);
  const [hoveredPiece, setHoveredPiece] = useState<number | null>(null);

  if (loading || progress.status === 'loading') return <p role="status" className="p-6">{t("Loading your progress...")}</p>;
  if (progress.status === 'signed-out') return <p role="status" className="p-6">{t("Sign in to view your progress.")}</p>;
  if (progress.status === 'error') return <div className="max-w-[480px] mx-auto p-6">
    <p role="alert" className="mb-4">{t("Your progress could not be loaded. Please try again.")}</p>
    <NeoButton onClick={retry}>{t("Try again")}</NeoButton>
  </div>;
  const recorded = progress.summary.recordedProgress;
  const ledger = activity.status === 'ready' ? activity.ledger : null;
  const totalPieces = ledger ? ledger.rewards.length : 0;
  const STATS = [
    { label: 'Completed Exchanges', value: String(progress.summary.completedExchanges), unit: 'exchanges', color: '#FFD100', icon: 'chat' },
    { label: 'Conversations With Replies', value: String(progress.summary.conversationsWithReplies), unit: 'conversations', color: '#2DD36F', icon: 'chat' },
    { label: 'Recorded Milestones', value: ledger ? String(ledger.milestones.length) : '…', unit: 'milestones', color: '#2D63EB', icon: 'star' },
  ];
  // B15: the board grid and completion % come from the recorded piece count (Dexie read model, live).
  const boardPieces = recordedBoardPieces(totalPieces);
  const filledCount = boardPieces.filter((p) => p.filled).length;
  const filledPercentage = (filledCount / 25) * 100;


  return (
    <div className="relative mx-auto w-full max-w-6xl px-6 pt-6 pb-8 lg:px-8">
      {/* Animated header with celebration particles */}
      <div style={{ position: 'relative', marginBottom: '1.5rem' }}>
        <h1
          style={{
            fontFamily: 'var(--font-body)',
            fontWeight: 800,
            fontSize: '2rem',
            letterSpacing: '-0.03em',
            color: '#000',
            marginBottom: '0.25rem',
            position: 'relative',
            display: 'inline-block',
          }}
        >
          {t("Your Progress ")}<div
            style={{
              position: 'absolute',
              top: '-8px',
              right: '-32px',
              animation: 'floatY 2s ease-in-out infinite',
            }}
          >
            <Icon type="sparkles" color="#FFD100" size={20} />
          </div>
        </h1>
        <p
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: '0.875rem',
            color: '#666',
            fontWeight: 500,
          }}
        >
          {t("Recorded puzzle totals and completed exchanges saved on this device. ")}</p>
      </div>

      <div className="grid grid-cols-1 gap-x-6 lg:grid-cols-2 lg:gap-x-8 items-start">
      <NeoCard className="p-4 mb-5 min-w-0 lg:col-start-2 lg:row-start-2">
        <p className="text-sm">{t(recorded ? 'Your legacy recorded puzzle totals are shown below.' : 'No legacy puzzle totals are recorded on this device.')} {t("Eligible saved check-ins can earn a piece in the recorded board below.")}</p>
        <details className="mt-3">
          <summary className="font-bold cursor-pointer">{t("Recorded pieces by activity")}</summary>
          <dl className="mt-2">{([
            ['conversations', 'Conversations'], ['check_ins', 'Check-ins'], ['breathing', 'Breathing'],
            ['tasks', 'Tasks'], ['bonuses', 'Bonuses'],
          ] as const).map(([key, label]) => <div key={key} className="flex justify-between gap-4 py-1">
            <dt>{t(label)}</dt><dd>{recorded?.pieces_by_source[key] ?? 0}</dd>
          </div>)}</dl>
        </details>
      </NeoCard>

      {/* Recorded total; the expanded board fills one slot per recorded piece (B15). */}
      <div className="min-w-0 lg:col-start-1 lg:row-start-2" role="button" tabIndex={0} aria-label={t("Recorded puzzle board")} aria-expanded={jigsawExpanded} onKeyDown={activateWithKeyboard}
        style={{
          background: jigsawExpanded ? '#1a54b8' : '#2D63EB',
          border: '2.5px solid #000',
          borderRadius: '1.25rem',
          boxShadow: jigsawExpanded ? '10px 10px 0 0 #000' : '6px 6px 0 0 #000',
          padding: jigsawExpanded ? '2rem' : '1.5rem',
          marginBottom: '1.25rem',
          position: 'relative',
          overflow: 'hidden',
          cursor: 'pointer',
          transition: 'all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
          transform: jigsawExpanded ? 'scale(1.02)' : 'scale(1)',
          minHeight: jigsawExpanded ? '480px' : 'auto',
        }}
        onClick={() => setJigsawExpanded(!jigsawExpanded)}
      >
        {/* Background decorations */}
        <div
          style={{
            position: 'absolute',
            right: '-1.5rem',
            top: '-1.5rem',
            width: '8rem',
            height: '8rem',
            borderRadius: '50%',
            background: 'rgba(255,255,255,0.07)',
            border: '2px solid rgba(255,255,255,0.1)',
            transition: 'all 0.4s ease',
            transform: jigsawExpanded ? 'scale(1.5) translate(-20%, 20%)' : 'scale(1)',
          }}
        />

        {t(!jigsawExpanded ? (
          // Collapsed view
          <>
            <p
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: '0.75rem',
                color: 'rgba(255,255,255,0.65)',
                fontWeight: 500,
                marginBottom: '0.375rem',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}
            >
              {t("Recorded Puzzle Pieces ")}</p>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Icon type="puzzle" color="#fff" size={48} />
                <p
                  style={{
                    fontFamily: 'var(--font-body)',
                    fontWeight: 800,
                    fontSize: '3.5rem',
                    color: '#fff',
                    lineHeight: 1,
                    letterSpacing: '-0.03em',
                  }}
                >
                  {totalPieces}
                </p>
              </div>
              <div
                style={{
                  background: 'rgba(255,255,255,0.2)',
                  border: '2px solid rgba(255,255,255,0.3)',
                  borderRadius: '50%',
                  width: '36px',
                  height: '36px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'transform 0.3s ease',
                }}
              >
                <Icon type="arrow" color="#fff" size={20} />
              </div>
            </div>
            <p
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: '0.875rem',
                color: 'rgba(255,255,255,0.6)',
              }}
            >
              {t("pieces recorded on this device · Tap to see your board ")}</p>
          </>
        ) : (
          // Expanded view - Jigsaw puzzle
          <div
            style={{
              animation: 'fadeUp 0.5s ease both',
              position: 'relative',
              zIndex: 1,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <div>
                <p
                  style={{
                    fontFamily: 'var(--font-body)',
                    fontSize: '0.75rem',
                    color: 'rgba(255,255,255,0.65)',
                    fontWeight: 500,
                    marginBottom: '0.25rem',
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                  }}
                >
                  {t("How Far You've Come ")}</p>
                <p
                  style={{
                    fontFamily: 'var(--font-body)',
                    fontWeight: 700,
                    fontSize: '1.5rem',
                    color: '#fff',
                    lineHeight: 1,
                  }}
                >
                  {t("Your Wellness Journey ")}</p>
              </div>
              <div
                style={{
                  background: 'rgba(255,255,255,0.2)',
                  border: '2px solid rgba(255,255,255,0.3)',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transform: 'rotate(180deg)',
                  cursor: 'pointer',
                }}
                role="button" tabIndex={0} aria-label={t("Close recorded puzzle board")} onKeyDown={activateWithKeyboard}
                onClick={(e) => {
                  e.stopPropagation();
                  setJigsawExpanded(false);
                }}
              >
                <Icon type="arrow" color="#fff" size={18} />
              </div>
            </div>

            {/* 5x5 Jigsaw Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(5, 1fr)',
                gap: '6px',
                marginBottom: '1rem',
                background: 'rgba(0,0,0,0.15)',
                padding: '1rem',
                borderRadius: '12px',
                border: '2px solid rgba(255,255,255,0.1)',
                position: 'relative',
              }}
            >
              {boardPieces.map((piece, i) => (
                <div
                  key={i}
                  style={{
                    aspectRatio: '1',
                    background: piece.filled
                      ? `linear-gradient(135deg, ${piece.color} 0%, ${piece.color}dd 100%)`
                      : '#f0f0f0',
                    border: piece.filled ? '2px solid rgba(0,0,0,0.2)' : '2px solid rgba(0,0,0,0.08)',
                    borderRadius: '6px',
                    position: 'relative',
                    overflow: 'visible',
                    transition: 'all 0.3s ease',
                    animation: `fadeUp 0.4s ease ${i * 0.02}s both`,
                    cursor: piece.filled ? 'pointer' : 'default',
                    transform: hoveredPiece === i && piece.filled ? 'scale(1.08)' : 'scale(1)',
                    zIndex: hoveredPiece === i ? 10 : 1,
                  }}
                  onMouseEnter={() => piece.filled && setHoveredPiece(i)}
                  onMouseLeave={() => setHoveredPiece(null)}
                >
                  {t(piece.filled ? (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background: 'rgba(255,255,255,0.15)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: '4px',
                      }}
                    >
                      <img
                        src="https://api.dicebear.com/7.x/notionists/svg?seed=Felix&backgroundColor=transparent"
                        alt="avatar piece"
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          opacity: 0.9,
                          filter: `hue-rotate(${i * 15}deg)`,
                        }}
                      />
                    </div>
                  ) : (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon type="lock" color="#ccc" size={18} />
                    </div>
                  ))}

                  {/* Tooltip on hover */}
                  {hoveredPiece === i && piece.filled && (
                    <div
                      style={{
                        position: 'absolute',
                        bottom: '110%',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        background: '#fff',
                        border: '2.5px solid #000',
                        borderRadius: '8px',
                        padding: '0.5rem 0.75rem',
                        boxShadow: '4px 4px 0 #000',
                        whiteSpace: 'nowrap',
                        zIndex: 100,
                        animation: 'fadeUp 0.2s ease both',
                        minWidth: '180px',
                        width: 'max-content',
                        maxWidth: '220px',
                      }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', marginBottom: '0.25rem' }}>
                        <div
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            background: piece.color,
                            border: '1.5px solid #000',
                          }}
                        />
                        <p
                          style={{
                            fontFamily: 'var(--font-body)',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            color: '#000',
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em',
                          }}
                        >
                          {piece.emotion}
                        </p>
                      </div>
                      <p
                        style={{
                          fontFamily: 'var(--font-body)',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: '#000',
                          marginBottom: '0.125rem',
                        }}
                      >
                        {piece.achievement}
                      </p>
                      <p
                        style={{
                          fontFamily: 'var(--font-body)',
                          fontSize: '0.65rem',
                          color: '#666',
                          lineHeight: 1.4,
                          whiteSpace: 'normal',
                        }}
                      >
                        {piece.description}
                      </p>
                      {/* Arrow pointer */}
                      <div
                        style={{
                          position: 'absolute',
                          bottom: '-8px',
                          left: '50%',
                          transform: 'translateX(-50%)',
                          width: 0,
                          height: 0,
                          borderLeft: '8px solid transparent',
                          borderRight: '8px solid transparent',
                          borderTop: '8px solid #000',
                        }}
                      />
                      <div
                        style={{
                          position: 'absolute',
                          bottom: '-5px',
                          left: '50%',
                          transform: 'translateX(-50%)',
                          width: 0,
                          height: 0,
                          borderLeft: '6px solid transparent',
                          borderRight: '6px solid transparent',
                          borderTop: '6px solid #fff',
                        }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Progress indicator */}
            <div
              style={{
                background: 'rgba(255,255,255,0.15)',
                borderRadius: '8px',
                padding: '0.75rem 1rem',
                border: '2px solid rgba(255,255,255,0.2)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <span
                  style={{
                    fontFamily: 'var(--font-body)',
                    fontSize: '0.75rem',
                    color: 'rgba(255,255,255,0.8)',
                    fontWeight: 600,
                  }}
                >
                  {t("Completion Progress ")}</span>
                <span
                  style={{
                    fontFamily: 'var(--font-body)',
                    fontSize: '0.75rem',
                    color: '#fff',
                    fontWeight: 700,
                  }}
                >
                  {Math.round(filledPercentage)}%
                </span>
              </div>
              <div
                style={{
                  width: '100%',
                  height: '8px',
                  background: 'rgba(0,0,0,0.2)',
                  borderRadius: '4px',
                  overflow: 'hidden',
                  border: '1px solid rgba(255,255,255,0.15)',
                }}
              >
                <div
                  style={{
                    width: `${filledPercentage}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #FFD100 0%, #2DD36F 100%)',
                    borderRadius: '4px',
                    transition: 'width 0.6s ease',
                  }}
                />
              </div>
              <p
                style={{
                  fontFamily: 'var(--font-body)',
                  fontSize: '0.7rem',
                  color: 'rgba(255,255,255,0.6)',
                  marginTop: '0.5rem',
                  textAlign: 'center',
                }}
              >
                {filledCount} {t("of 25 pieces recorded on this device ")}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Enhanced Stats grid with hover effects */}
      <div className="grid grid-cols-3 gap-2.5 mb-5 min-w-0 lg:col-span-2 lg:row-start-1 lg:gap-6">
        {STATS.map((stat) => (
          <div
            key={stat.label}
            style={{
              background: hoveredStat === stat.label ? '#f8f8f8' : '#fff',
              border: '2.5px solid #000',
              borderRadius: '1rem',
              boxShadow: hoveredStat === stat.label ? '6px 6px 0 0 #000' : '4px 4px 0 0 #000',
              padding: '0.875rem 0.75rem',
              textAlign: 'center',
              cursor: 'pointer',
              transition: 'all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)',
              transform: hoveredStat === stat.label ? 'translateY(-2px) scale(1.02)' : 'translateY(0) scale(1)',
              position: 'relative',
              overflow: 'hidden',
            }}
            onMouseEnter={() => setHoveredStat(stat.label)}
            onMouseLeave={() => setHoveredStat(null)}
          >
            {hoveredStat === stat.label && (
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: '3px',
                  background: `linear-gradient(90deg, ${stat.color} 0%, transparent 100%)`,
                  animation: 'shimmer 1.5s ease-in-out infinite',
                }}
              />
            )}
            <div
              style={{
                marginBottom: '0.5rem',
                display: 'flex',
                justifyContent: 'center',
                animation: hoveredStat === stat.label ? 'floatY 1s ease-in-out infinite' : 'none',
              }}
            >
              <Icon type={stat.icon} color={stat.color} size={24} />
            </div>
            <p style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '1.3rem', color: '#000', lineHeight: 1 }}>
              {stat.value}
            </p>
            <p
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: '0.62rem',
                color: '#aaa',
                marginTop: '2px',
                fontWeight: 500,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
              }}
            >
              {stat.unit}
            </p>
            <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.68rem', color: '#666', marginTop: '2px', fontWeight: 500 }}>
              {stat.label}
            </p>
          </div>
        ))}
      </div>

      </div>

      <ActivityAvailability legacyTotal={recorded?.jigsaw_pieces} totals={{ completedExchanges: progress.summary.completedExchanges, conversations: progress.summary.conversationsWithReplies }} />
      {DesignPreviews && <DesignPreviews totalPieces={totalPieces} completedExchanges={progress.summary.completedExchanges} conversationsWithReplies={progress.summary.conversationsWithReplies} />}
    </div>
  );
}
