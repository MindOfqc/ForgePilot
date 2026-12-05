import Image from "next/image";
import { clsx } from "clsx";

export function ForgeMark({ className }: { className?: string }) {
  return (
    <Image
      src="/forgepilot-icon.svg"
      alt=""
      aria-hidden="true"
      width={40}
      height={40}
      unoptimized
      className={clsx("forge-mark", className)}
    />
  );
}
