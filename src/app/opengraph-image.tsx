import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "M&B Development — Deal calculators";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: 1200,
          height: 630,
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#101012",
          padding: "0",
          position: "relative",
        }}
      >
        {/* Gold top bar */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 10,
            backgroundColor: "#F2AA3B",
          }}
        />

        {/* Main content area */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "flex-start",
            flex: 1,
            paddingLeft: 100,
            paddingRight: 100,
            paddingTop: 40,
            gap: 0,
          }}
        >
          {/* Mark + wordmark row */}
          <div style={{ display: "flex", alignItems: "center", gap: 36 }}>
            {/* M&B mark */}
            <svg
              width="120"
              height="120"
              viewBox="0 0 200 200"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                fill="#F2AA3B"
                d="M100 4L200 66V96L100 34L0 96V66Z"
              />
              <path
                fill="#FFFFFF"
                fillRule="evenodd"
                d="M106 104L192 104V134L182 146L192 158V196H106ZM130 122V138H166V122ZM130 156V178H166V156ZM8 196V104H31L51 131L71 104H94V196H69V144L51 168L33 144V196Z"
              />
            </svg>

            {/* Brand name */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              <span
                style={{
                  fontSize: 72,
                  fontWeight: 800,
                  color: "#FFFFFF",
                  letterSpacing: "-2px",
                  lineHeight: 1,
                }}
              >
                M&amp;B Development
              </span>
              <span
                style={{
                  fontSize: 32,
                  color: "#F2AA3B",
                  fontWeight: 500,
                  letterSpacing: "0px",
                }}
              >
                Deal calculators
              </span>
            </div>
          </div>

          {/* Divider */}
          <div
            style={{
              width: 80,
              height: 3,
              backgroundColor: "#F2AA3B",
              marginTop: 52,
              marginBottom: 36,
            }}
          />

          {/* Tagline */}
          <span
            style={{
              fontSize: 42,
              color: "#F5F4F0",
              fontWeight: 600,
              lineHeight: 1.2,
            }}
          >
            House flip profit, cash and max offer
          </span>
        </div>

        {/* Gold bottom bar */}
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: 4,
            backgroundColor: "#F2AA3B",
            opacity: 0.4,
          }}
        />
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
