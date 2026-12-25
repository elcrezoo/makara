/** Film makarası. Dönen kısım ayrı gruptadır. */
export const Logo = ({ size = 28 }: { size?: number }) => (
  <svg className="logo" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <path d="M28 52h36v8H28z" fill="var(--pencil)" />
    <path d="M48 54h3.500v4H48zM56 54h3.500v4H56z" fill="var(--table)" />
    <g className="reel">
      <path fillRule="evenodd" fill="var(--pencil)" d="M28 4a28 28 0 1 1 0 56a28 28 0 0 1 0-56Z
        M28 9.5a6 6 0 1 0 0 12a6 6 0 0 0 0-12Z M43.7 20.9a6 6 0 1 0 0 12a6 6 0 0 0 0-12Z M37.7 39.4a6 6 0 1 0 0 12a6 6 0 0 0 0-12Z M18.3 39.4a6 6 0 1 0 0 12a6 6 0 0 0 0-12Z M12.3 20.9a6 6 0 1 0 0 12a6 6 0 0 0 0-12Z" />
      <circle cx="28" cy="32" r="3.2" fill="var(--table)" />
    </g>
  </svg>
)
