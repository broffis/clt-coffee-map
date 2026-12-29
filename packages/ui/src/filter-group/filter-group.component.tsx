import type { ComponentProps } from "react";

type FilterGroupProps =
  | ({ as: "section" } & ComponentProps<"section">)
  | ({ as: "fieldset" } & ComponentProps<"fieldset">);

export function FilterGroup(props: FilterGroupProps) {
  if (props.as === "section") {
    const { as, className, ...sectionProps } = props;
    return (
      <section
        {...sectionProps}
        className={
          className ? `ui-filter-group ${className}` : "ui-filter-group"
        }
      />
    );
  }

  const { as, className, ...fieldsetProps } = props;
  return (
    <fieldset
      {...fieldsetProps}
      className={className ? `ui-filter-group ${className}` : "ui-filter-group"}
    />
  );
}
