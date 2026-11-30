import Image from "next/image";

export type SpriteMotion = "none" | "idle" | "shake" | "banish";

interface SpriteProps {
  src: string;
  alt: string;
  size?: number;
  motion?: SpriteMotion;
  className?: string;
  priority?: boolean;
}

const MOTION_CLASS: Record<SpriteMotion, string> = {
  none: "",
  idle: "animate-pixel-bob",
  shake: "animate-pixel-shake",
  banish: "animate-pixel-banish",
};

/**
 * 🟢 [PLUMBING / TS HELPERS / TESTS]
 * Pixel sprite. `unoptimized` keeps the original pixels so
 * `image-rendering: pixelated` is not undone by the Next.js image optimizer.
 */
export function Sprite({
  src,
  alt,
  size = 64,
  motion = "none",
  className = "",
  priority,
}: SpriteProps) {
  return (
    <Image
      src={src}
      alt={alt}
      width={size}
      height={size}
      unoptimized
      priority={priority}
      className={`pixelated object-contain ${MOTION_CLASS[motion]} ${className}`}
    />
  );
}
