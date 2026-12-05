'use client';
/** DEVELOPMENT-ONLY design previews with SAMPLE data. Never imported in production builds (see progress/page.tsx). */
import { useState } from 'react';
import { useI18n } from '@/lib/i18n/I18n';
import { Icon } from './ProgressIcon';

const EMOTION_COLORS = {
  calm: '#A5D6A7',
  happy: '#FFD100',
  anxious: '#FF8A65',
  sad: '#90CAF9',
  growth: '#845EC2',
};

export default function DesignPreviews({ totalPieces, completedExchanges, conversationsWithReplies }: { totalPieces: number; completedExchanges: number; conversationsWithReplies: number }) {
  const { t } = useI18n();
  const [selectedMoodDay, setSelectedMoodDay] = useState<number | null>(null);
  // Mock mood data for the chart (last 7 days)
  const moodData = [
    { day: 'Mon', mood: 6.5, color: '#90CAF9' },
    { day: 'Tue', mood: 7.2, color: '#A5D6A7' },
    { day: 'Wed', mood: 5.8, color: '#FF8A65' },
    { day: 'Thu', mood: 7.8, color: '#FFD100' },
    { day: 'Fri', mood: 8.2, color: '#2DD36F' },
    { day: 'Sat', mood: 7.5, color: '#A5D6A7' },
    { day: 'Sun', mood: 7.9, color: '#FFD100' },
  ];

  const maxMood = 10;

  // Activity heatmap data (last 8 weeks)
  const generateHeatmapData = () => {
    const weeks = 8;
    const days = 7;
    const data = [];
    for (let w = 0; w < weeks; w++) {
      for (let d = 0; d < days; d++) {
        const intensity = (w + d) % 5; // Stable preview, never inferred user activity.
        data.push({ week: w, day: d, intensity });
      }
    }
    return data;
  };

  const heatmapData = generateHeatmapData();

  return (
      <details className="mt-5"><summary className="font-bold cursor-pointer mb-5">{t("Design previews (sample data, not your activity)")}</summary>
      <p role="note" className="text-sm mb-5">{t("The puzzle illustration, sample mood chart and sample heatmap are previews. They do not represent your saved activities or mood.")}</p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 items-start min-w-0">
      {/* Sample mood data is not read from sensitive check-in ratings. */}
      <div
        style={{
          background: '#fff',
          border: '2.5px solid #000',
          borderRadius: '1.25rem',
          boxShadow: '6px 6px 0 0 #000',
          padding: '1.25rem',
          marginBottom: '1.25rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <h3 style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '1.1rem', color: '#000', letterSpacing: '-0.02em' }}>
            {t("Mood Trends (Preview) ")}</h3>
          <Icon type="trendingUp" color="#2DD36F" size={20} />
        </div>

        {/* Simple bar chart */}
        <div role="img" aria-label={t("Sample mood chart (preview only)")} style={{ display: 'flex', alignItems: 'flex-end', gap: '0.5rem', height: '120px', marginBottom: '0.75rem' }}>
          {moodData.map((data, i) => (
            <div
              key={i}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.375rem',
                cursor: 'pointer',
              }}
              onMouseEnter={() => setSelectedMoodDay(i)}
              onMouseLeave={() => setSelectedMoodDay(null)}
            >
              <div
                style={{
                  width: '100%',
                  height: `${(data.mood / maxMood) * 96}px`,
                  background: `linear-gradient(180deg, ${data.color} 0%, ${data.color}aa 100%)`,
                  border: '2px solid #000',
                  borderRadius: '6px 6px 0 0',
                  transition: 'all 0.3s ease',
                  transform: selectedMoodDay === i ? 'scale(1.05)' : 'scale(1)',
                  boxShadow: selectedMoodDay === i ? '0 4px 0 #000' : 'none',
                  position: 'relative',
                }}
              >
                {selectedMoodDay === i && (
                  <div
                    style={{
                      position: 'absolute',
                      bottom: '100%',
                      left: '50%',
                      transform: 'translateX(-50%)',
                      background: '#000',
                      color: '#fff',
                      padding: '0.25rem 0.5rem',
                      borderRadius: '6px',
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      marginBottom: '4px',
                    }}
                  >
                    {data.mood.toFixed(1)}
                  </div>
                )}
              </div>
              <span
                style={{
                  fontFamily: 'var(--font-body)',
                  fontSize: '0.7rem',
                  color: selectedMoodDay === i ? '#000' : '#999',
                  fontWeight: selectedMoodDay === i ? 700 : 500,
                }}
              >
                {data.day}
              </span>
            </div>
          ))}
        </div>

        <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: '#666', textAlign: 'center', lineHeight: 1.5 }}>
          {t("Sample mood values for the preview, not your mood history. ")}</p>
      </div>

      {/* Activity Heatmap */}
      <div
        style={{
          background: '#fff',
          border: '2.5px solid #000',
          borderRadius: '1.25rem',
          boxShadow: '6px 6px 0 0 #000',
          padding: '1.25rem',
          marginBottom: '1.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <h3 style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '1.1rem', color: '#000', letterSpacing: '-0.02em' }}>
            {t("Activity Heatmap (Preview) ")}</h3>
          <Icon type="calendar" color="#2D63EB" size={20} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          {[0, 1, 2, 3, 4, 5, 6].map((day) => (
            <div key={day} style={{ display: 'flex', gap: '3px' }}>
              {heatmapData
                .filter((d) => d.day === day)
                .map((d, i) => {
                  const intensityColors = ['#f0f0f0', '#c8e6c9', '#81c784', '#4caf50', '#2e7d32'];
                  return (
                    <div
                      key={i}
                      style={{
                        width: '100%',
                        aspectRatio: '1',
                        background: intensityColors[d.intensity],
                        border: '1px solid rgba(0,0,0,0.1)',
                        borderRadius: '3px',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = 'scale(1.2)';
                        e.currentTarget.style.zIndex = '10';
                        e.currentTarget.style.boxShadow = '0 2px 4px rgba(0,0,0,0.2)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = 'scale(1)';
                        e.currentTarget.style.zIndex = '1';
                        e.currentTarget.style.boxShadow = 'none';
                      }}
                      title={`${d.intensity} activities`}
                    />
                  );
                })}
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.75rem' }}>
          <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: '#999' }}>{t("Less")}</p>
          <div style={{ display: 'flex', gap: '3px' }}>
            {[0, 1, 2, 3, 4].map((i) => {
              const colors = ['#f0f0f0', '#c8e6c9', '#81c784', '#4caf50', '#2e7d32'];
              return (
                <div
                  key={i}
                  style={{
                    width: '12px',
                    height: '12px',
                    background: colors[i],
                    border: '1px solid rgba(0,0,0,0.1)',
                    borderRadius: '2px',
                  }}
                />
              );
            })}
          </div>
          <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: '#999' }}>{t("More")}</p>
        </div>
      </div>

      {/* Emotional Growth Card */}
      <div
        style={{
          background: 'linear-gradient(135deg, #A5D6A7 0%, #81C784 100%)',
          border: '2.5px solid #000',
          borderRadius: '1.25rem',
          boxShadow: '6px 6px 0 0 #000',
          padding: '1.25rem',
          marginBottom: '1.5rem',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: '-40px',
            right: '-40px',
            width: '120px',
            height: '120px',
            borderRadius: '50%',
            background: 'rgba(255,255,255,0.15)',
            border: '2px solid rgba(255,255,255,0.2)',
          }}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <Icon type="brain" color="#1B5E20" size={24} />
          <h3 style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '1rem', color: '#1B5E20' }}>
            {t("Emotional Growth (Preview) ")}</h3>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
          {Object.entries(EMOTION_COLORS).map(([emotion, color]) => (
            <div
              key={emotion}
              style={{
                background: color,
                border: '2px solid rgba(0,0,0,0.15)',
                borderRadius: '8px',
                padding: '0.375rem 0.625rem',
                fontSize: '0.7rem',
                fontWeight: 600,
                color: '#000',
                textTransform: 'capitalize',
                cursor: 'pointer',
                transition: 'transform 0.2s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'scale(1.05)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'scale(1)';
              }}
            >
              {emotion}
            </div>
          ))}
        </div>
        <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.75rem', color: '#2E7D32', lineHeight: 1.5 }}>
          {t("Example colors for the puzzle preview, not an assessment of your emotions. ")}</p>
      </div>

      {/* Shareable Progress Card */}
      <div
        style={{
          background: '#000',
          border: '2.5px solid #000',
          borderRadius: '1.25rem',
          boxShadow: '6px 6px 0 0 #FFD100',
          padding: '1.5rem',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: '-60px',
            right: '-60px',
            width: '180px',
            height: '180px',
            borderRadius: '50%',
            background: 'rgba(255,209,0,0.1)',
            border: '2px solid rgba(255,209,0,0.2)',
          }}
        />

        <div style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
            <Icon type="sparkles" color="#FFD100" size={24} />
            <h3 style={{ fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: '1.1rem', color: '#fff' }}>
              {t("Progress Card Preview ")}</h3>
          </div>

          <div
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '2px solid rgba(255,255,255,0.15)',
              borderRadius: '12px',
              padding: '1rem',
              marginBottom: '1rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
              <div>
                <p style={{ fontFamily: 'var(--font-body)', fontSize: '2rem', fontWeight: 800, color: '#FFD100', lineHeight: 1 }}>
                  {totalPieces}
                </p>
                <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: 'rgba(255,255,255,0.6)' }}>{t("pieces collected")}</p>
              </div>
              <div>
                <p style={{ fontFamily: 'var(--font-body)', fontSize: '2rem', fontWeight: 800, color: '#2DD36F', lineHeight: 1 }}>{completedExchanges}</p>
                <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: 'rgba(255,255,255,0.6)' }}>{t("completed exchanges")}</p>
              </div>
              <div>
                <p style={{ fontFamily: 'var(--font-body)', fontSize: '2rem', fontWeight: 800, color: '#2D63EB', lineHeight: 1 }}>{conversationsWithReplies}</p>
                <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.7rem', color: 'rgba(255,255,255,0.6)' }}>{t("conversations with replies")}</p>
              </div>
            </div>
            <p
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: '0.75rem',
                color: 'rgba(255,255,255,0.7)',
                textAlign: 'center',
                fontStyle: 'italic',
              }}
            >
              {t("Recorded activity only. No streak or mood score is inferred. ")}</p>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button disabled title={t("Progress card export is not available")}
              style={{
                flex: 1,
                background: '#FFD100',
                border: '2px solid #000',
                borderRadius: '12px',
                padding: '0.75rem',
                fontFamily: 'var(--font-body)',
                fontSize: '0.875rem',
                fontWeight: 700,
                color: '#000',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                boxShadow: '3px 3px 0 #000',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.boxShadow = '4px 4px 0 #000';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = '3px 3px 0 #000';
              }}
            >
              <Icon type="download" color="#000" size={18} />
              {t("Download (Unavailable) ")}</button>
            <button disabled title={t("Progress card export is not available")}
              style={{
                flex: 1,
                background: 'transparent',
                border: '2px solid #fff',
                borderRadius: '12px',
                padding: '0.75rem',
                fontFamily: 'var(--font-body)',
                fontSize: '0.875rem',
                fontWeight: 700,
                color: '#fff',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.1)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
              }}
            >
              <Icon type="share" color="#fff" size={18} />
              {t("Share (Unavailable) ")}</button>
          </div>

          <p
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: '0.65rem',
              color: 'rgba(255,255,255,0.5)',
              textAlign: 'center',
              marginTop: '0.75rem',
            }}
          >
            {t("Preview only · Download and sharing are unavailable ")}</p>
        </div>
      </div>
      </div>
      </details>
  );
}
