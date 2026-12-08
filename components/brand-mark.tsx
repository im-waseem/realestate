import Image from "next/image";

export function BrandMark({ size = 34, className = "" }: { size?: number; className?: string }) {
  return (
    <Image
      src="/brand-logo.png"
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      unoptimized
      className={className ? `nb-brand-mark ${className}` : "nb-brand-mark"}
      style={{
        width: size,
        height: size,
      }}
    />
  );
}
