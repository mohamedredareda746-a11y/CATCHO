import Image from "next/image";

/**
 * Image optimization wrapper.
 * Known CDN hosts (Unsplash seed/demo photography) go through next/image
 * (resize/WebP/lazy); arbitrary merchant URLs fall back to a plain <img>
 * so user-supplied hosts never break rendering.
 */
const OPTIMIZED_HOSTS = ["images.unsplash.com"];

function isOptimizable(src: string): boolean {
  try {
    return OPTIMIZED_HOSTS.includes(new URL(src).hostname);
  } catch {
    return false;
  }
}

export function SmartImage({
  src,
  alt,
  fill = false,
  sizes,
  priority = false,
  className,
}: {
  src: string;
  alt: string;
  fill?: boolean;
  sizes?: string;
  priority?: boolean;
  className?: string;
}) {
  if (isOptimizable(src)) {
    return (
      <Image
        src={src}
        alt={alt}
        fill={fill}
        sizes={sizes}
        priority={priority}
        className={className}
        {...(fill ? {} : { width: 900, height: 675 })}
      />
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return fill ? (
    <img src={src} alt={alt} loading={priority ? "eager" : "lazy"} className={className + " absolute inset-0 h-full w-full object-cover"} />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} loading={priority ? "eager" : "lazy"} className={className} />
  );
}
