import type { HTMLAttributes } from "react";

const sizes = {
  sm: {
    wh: 8,
    c: 4,
    r: 2.5,
  },
  md: {
    wh: 10,
    c: 5,
    r: 4,
  },
};

export const AgentIcon = ({
  size = "md",
  ...props
}: HTMLAttributes<HTMLOrSVGElement> & { size?: "sm" | "md" }) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="44"
      height="44"
      viewBox="0 0 44 44"
      fill="none"
    >
      <g filter="url(#filter0_iif_310_31383)">
        <circle
          cx="22"
          cy="22"
          r="20.625"
          fill="url(#paint0_radial_310_31383)"
        />
      </g>
      <defs>
        <filter
          id="filter0_iif_310_31383"
          x="-10.225"
          y="-10.225"
          width="64.45"
          height="64.45"
          filterUnits="userSpaceOnUse"
          color-interpolation-filters="sRGB"
        >
          <feFlood flood-opacity="0" result="BackgroundImageFix" />
          <feBlend
            mode="normal"
            in="SourceGraphic"
            in2="BackgroundImageFix"
            result="shape"
          />
          <feColorMatrix
            in="SourceAlpha"
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
            result="hardAlpha"
          />
          <feOffset dx="-7" dy="7" />
          <feGaussianBlur stdDeviation="10" />
          <feComposite in2="hardAlpha" operator="arithmetic" k2="-1" k3="1" />
          <feColorMatrix
            type="matrix"
            values="0 0 0 0 0.99625 0 0 0 0 0.9875 0 0 0 0 1 0 0 0 0.22 0"
          />
          <feBlend
            mode="normal"
            in2="shape"
            result="effect1_innerShadow_310_31383"
          />
          <feColorMatrix
            in="SourceAlpha"
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
            result="hardAlpha"
          />
          <feOffset dx="3" dy="-8" />
          <feGaussianBlur stdDeviation="10" />
          <feComposite in2="hardAlpha" operator="arithmetic" k2="-1" k3="1" />
          <feColorMatrix
            type="matrix"
            values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 1 0"
          />
          <feBlend
            mode="normal"
            in2="effect1_innerShadow_310_31383"
            result="effect2_innerShadow_310_31383"
          />
          <feGaussianBlur
            stdDeviation="0.25"
            result="effect3_foregroundBlur_310_31383"
          />
        </filter>
        <radialGradient
          id="paint0_radial_310_31383"
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(19.3409 20.0631) rotate(114.696) scale(19.1079)"
        >
          <stop stop-color="white" stop-opacity="0" />
          <stop offset="0.630208" stop-color="#5DB8D4" stop-opacity="0.31" />
          <stop offset="1" stop-color="#D500F9" />
        </radialGradient>
      </defs>
    </svg>
  );
};
