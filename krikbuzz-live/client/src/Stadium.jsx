import React from 'react';
// Repeating strips of seats and floodlights keep the illustration sharp at any size.
export default React.memo(function Stadium() {
  return (
    <svg
      className="stadium"
      viewBox="0 0 720 290"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x1="0" y1="1" x2=".85" y2="0">
          <stop stopColor="#0d3b33" />
          <stop offset=".6" stopColor="#19644f" />
          <stop offset="1" stopColor="#092c2c" />
        </linearGradient>
        <linearGradient id="pitch" x2="0" y2="1">
          <stop stopColor="#5c9c65" />
          <stop offset="1" stopColor="#174c40" />
        </linearGradient>
        <radialGradient id="lamp">
          <stop stopColor="#eeffc9" stopOpacity=".75" />
          <stop offset="1" stopColor="#b9fbc8" stopOpacity="0" />
        </radialGradient>
        <pattern id="seats" patternUnits="userSpaceOnUse" width="22" height="11">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
            <rect
              key={i}
              x={(i * 17) % 22}
              y={(i * 7) % 11}
              width={(i % 3) + 1}
              height="1.4"
              fill={['#449680', '#a0c690', '#64b9a2', '#318471', '#e9efba'][i % 5]}
            />
          ))}
        </pattern>
        <pattern id="light" patternUnits="userSpaceOnUse" width="6" height="6">
          <rect width="5" height="5" fill="#f6ffcf" rx="1" />
        </pattern>
        <g id="tower">
          <path d="M-4 0L-7 176H8L4 0Z" fill="#092f31" />
          <path
            d="M-4 0L-7 176M4 0L8 176M-5 28L5 37L-5 47L5 57L-5 67L5 77L-5 87L5 97L-5 107"
            fill="none"
            stroke="#5a9b7c"
            strokeWidth="1.4"
          />
          <g transform="rotate(-13)">
            <rect x="-40" y="-18" width="80" height="37" rx="3" fill="#0f463a" />
            <rect x="-36" y="-15" width="72" height="30" fill="url(#light)" />
          </g>
          <circle r="76" fill="url(#lamp)" />
        </g>
      </defs>
      <path fill="url(#sky)" d="M0 0H720V290H0Z" />
      <path d="M614 44L120 214L542 211Z M340 90L237 250L640 250Z" fill="#ccffb6" opacity=".08" />
      <path d="M615 45L330 226H457Z M340 89L375 196H485Z" fill="#dfffbf" opacity=".055" />
      {Array.from({ length: 64 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 83) % 720}
          cy={(i * 43) % 150}
          r={i % 3 === 1 ? 1 : 0.55}
          opacity=".35"
          fill="#e5fbc8"
        />
      ))}
      <use href="#tower" transform="translate(332,95) scale(.66)" />
      <use href="#tower" transform="translate(609,49) scale(.95)" />
      <path d="M0 102Q390 223 720 81V290H0Z" fill="#063830" />
      <path d="M0 120Q400 229 720 100V236H0Z" fill="url(#seats)" opacity=".8" />
      <g fill="none">
        <path d="M0 107Q400 220 723 84" stroke="#87bea0" strokeWidth="3" />
        <path d="M0 117Q400 235 723 96" stroke="#bdfcc1" strokeWidth="2" strokeDasharray="6 3" />
        <path d="M0 150Q400 242 723 142" stroke="#1d5245" strokeWidth="10" />
        <path d="M0 150Q400 242 723 142" stroke="#dcf6bc" strokeWidth="3" strokeDasharray="21 4" />
        <path d="M0 164Q400 253 723 151" stroke="#6dac89" strokeWidth="2" />
      </g>
      <path d="M0 234Q471 251 720 194V290H0Z" fill="url(#pitch)" stroke="#bcdf9e" strokeWidth="4" />
      <path
        d="M120 290L558 222L584 221L320 290M473 290L618 214L639 211L603 290M714 290L677 204L720 199V290"
        opacity=".20"
        fill="#c2e78c"
      />
      <path d="M0 254Q544 271 720 207" fill="none" stroke="#f4ffc7" strokeWidth="1.4" />
    </svg>
  );
});
