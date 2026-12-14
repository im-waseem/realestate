import Image from "next/image";

type BrandMarkProps = {
  size?: number;
  className?: string;
  tone?: "auto" | "light" | "dark";
};

export function BrandMark({ size = 34, className = "", tone = "auto" }: BrandMarkProps) {
  const sharedClass = className ? `nb-brand-mark ${className}` : "nb-brand-mark";
  const sharedStyle = { width: size, height: size };

  if (tone === "light") {
    return (
      <Image
        src="/brand-logo-light.png"
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        loading="eager"
        unoptimized
        className={sharedClass}
        style={{ ...sharedStyle, filter: "none" }}
      />
    );
  }

  if (tone === "dark") {
    return (
      <Image
        src="/brand-logo.png"
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        loading="eager"
        unoptimized
        className={sharedClass}
        style={sharedStyle}
      />
    );
  }

  return (
    <>
      <Image
        src="/brand-logo-light.png"
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        loading="eager"
        unoptimized
        className={`${sharedClass} nb-brand-mark--light`}
        style={sharedStyle}
      />
      <Image
        src="/brand-logo.png"
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        loading="eager"
        unoptimized
        className={`${sharedClass} nb-brand-mark--dark`}
        style={sharedStyle}
      />
    </>
  );
}
