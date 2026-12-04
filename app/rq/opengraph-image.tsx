import { ImageResponse } from "next/og";
import { QUICK_QUOTE_SERVICES } from "@/lib/rfq/quick-quote";

/**
 * Share image for the /rq/ quote link (WhatsApp, Facebook, etc.): a drawn
 * Damtech-branded quote form, not a photo, so nothing is presented as a
 * Damtech job. Waterline colours; the three-droplet mark from DamtechLogo.
 */
export const alt = "Damtech: request a quote for dam liners, steel water tanks, waterproofing and repairs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#031926";
const BLUE = "#026BC6";
const BLUE_SOFT = "#DBEAF8";
const PAPER = "#FBF9F4";
const STONE = "#55606A";
const DROP_GREY = "#C4CBD4";

const DROPLET_BACK_LEFT = "M46 20 C29 34 27 52 29 68 C32 78 46 82 46 82 C46 82 60 78 63 68 C65 52 63 34 46 20 Z";
const DROPLET_BACK_RIGHT = "M122 14 C98 32 94 58 96 80 C99 96 122 102 122 102 C122 102 145 96 148 80 C150 58 146 32 122 14 Z";
const DROPLET_FRONT = "M85 20 C62 38 55 65 57 88 C60 104 85 112 85 112 C85 112 110 104 113 88 C115 65 108 38 85 20 Z";

function Logo({ size: px }: { size: number }) {
  return (
    <svg width={px} height={px} viewBox="18 -7 138 138">
      <path fill={DROP_GREY} d={DROPLET_BACK_LEFT} />
      <path fill={DROP_GREY} d={DROPLET_BACK_RIGHT} />
      <path fill="none" stroke="#FFFFFF" strokeWidth="14" strokeLinejoin="round" d={DROPLET_FRONT} />
      <path fill={BLUE} d={DROPLET_FRONT} />
    </svg>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ fontSize: 16, color: STONE }}>{label}</div>
      <div style={{ display: "flex", height: 40, borderRadius: 6, border: "2px solid #D5DBE1", background: "#FFFFFF", alignItems: "center", padding: "0 14px", fontSize: 18, color: INK }}>
        {value}
      </div>
    </div>
  );
}

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: INK }}>
        {/* Left: brand and message */}
        <div style={{ width: 600, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 56px 48px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <Logo size={72} />
            <div style={{ fontSize: 44, letterSpacing: 4, color: "#FFFFFF" }}>DAMTECH</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ fontSize: 76, lineHeight: 1.02, color: "#FFFFFF" }}>Request a Quote</div>
            <div style={{ display: "flex", width: 120, height: 8, background: BLUE }} />
            <div style={{ fontSize: 28, lineHeight: 1.35, color: "#B9C3CC" }}>
              Dam liners, steel water tanks, waterproofing and repairs. Pick a service, add your email and location, and we&apos;ll quote.
            </div>
          </div>
          <div style={{ fontSize: 24, color: "#2B9FF3" }}>dam-tech.co.za/rq</div>
        </div>

        {/* Right: a quote form card */}
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", background: "#0B2A3F", padding: "36px 48px" }}>
          <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 12, background: PAPER, borderRadius: 14, padding: "26px 28px", boxShadow: "0 24px 60px rgba(0,0,0,0.35)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontSize: 30, color: INK }}>Request Quote</div>
              <Logo size={34} />
            </div>
            <div style={{ fontSize: 17, color: STONE }}>What do you need a quote for?</div>
            {QUICK_QUOTE_SERVICES.map((s, i) => {
              const picked = i === 1;
              return (
                <div
                  key={s.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    height: 40,
                    padding: "0 14px",
                    background: picked ? BLUE_SOFT : "#FFFFFF",
                    border: `2px solid ${picked ? BLUE : "#E3E7EB"}`,
                    borderLeft: `8px solid ${BLUE}`,
                    fontSize: 19,
                    color: INK,
                  }}
                >
                  <span>{s.title}</span>
                  {picked ? (
                    <svg width="22" height="22" viewBox="0 0 24 24">
                      <path d="M4 12.5 L9.5 18 L20 6.5" fill="none" stroke={BLUE} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : null}
                </div>
              );
            })}
            <div style={{ display: "flex", gap: 12, marginTop: 4 }}>
              <div style={{ flex: 1, display: "flex", flexDirection: "column" }}><Field label="Email" value="you@farm.co.za" /></div>
              <div style={{ flex: 1, display: "flex", flexDirection: "column" }}><Field label="Location" value="Your town" /></div>
            </div>
            <div style={{ display: "flex", height: 46, marginTop: 4, borderRadius: 6, background: BLUE, alignItems: "center", justifyContent: "center", fontSize: 20, color: "#FFFFFF" }}>
              Send my request
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
