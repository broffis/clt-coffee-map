import type { ComponentProps } from "react";

export type MessageProps = ComponentProps<"p"> & {
  tone?: "neutral" | "error" | "success";
};

export function Message({
  tone = "neutral",
  className,
  ...props
}: MessageProps) {
  return (
    <p
      {...props}
      className={["ui-message", `ui-message--${tone}`, className]
        .filter(Boolean)
        .join(" ")}
    />
  );
}
