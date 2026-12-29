import type { ComponentProps } from "react";

export const linkClassName = "ui-link";

export function Link({ className, ...props }: ComponentProps<"a">) {
  return (
    <a
      className={className ? `${linkClassName} ${className}` : linkClassName}
      {...props}
    />
  );
}
