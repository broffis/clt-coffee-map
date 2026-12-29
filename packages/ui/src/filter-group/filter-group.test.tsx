import { fireEvent, render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { withSharedStyles } from "../../../../tests/shared-style-helper";
import { FilterGroup } from "./filter-group.component";

describe("FilterGroup", () => {
  it("renders a named section with caller-owned controls and forwarded props", () => {
    const ref = createRef<HTMLElement>();
    const onChange = vi.fn();
    render(
      <FilterGroup
        as="section"
        aria-labelledby="heading"
        className="public-layout"
        data-testid="filters"
        ref={ref}
      >
        <h2 id="heading">Find a shop</h2>
        <label>
          Search
          <input onChange={onChange} />
        </label>
        <fieldset>
          <legend>Type</legend>
          <label>
            <input type="checkbox" /> Cafe
          </label>
        </fieldset>
      </FilterGroup>,
    );

    const section = screen.getByRole("region", { name: "Find a shop" });
    expect(section.tagName).toBe("SECTION");
    expect(section).toHaveClass("ui-filter-group", "public-layout");
    expect(ref.current).toBe(section);
    expect(
      within(section).getByRole("group", { name: "Type" }),
    ).toContainElement(screen.getByRole("checkbox", { name: "Cafe" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), {
      target: { value: "Cafe" },
    });
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("renders a fieldset with a legend, native disabled behavior and an action", () => {
    const ref = createRef<HTMLFieldSetElement>();
    const onClear = vi.fn();
    const { rerender } = render(
      <FilterGroup as="fieldset" className="admin-layout" ref={ref}>
        <legend>Filter shops</legend>
        <label>
          Status
          <select defaultValue="all">
            <option value="all">All</option>
          </select>
        </label>
        <button type="button" onClick={onClear}>
          Clear filters
        </button>
      </FilterGroup>,
    );
    const group = screen.getByRole("group", { name: "Filter shops" });
    expect(group.tagName).toBe("FIELDSET");
    expect(group).toHaveClass("ui-filter-group", "admin-layout");
    expect(ref.current).toBe(group);
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(onClear).toHaveBeenCalledOnce();

    rerender(
      <FilterGroup as="fieldset" disabled>
        <legend>Filter shops</legend>
        <button type="button">Clear filters</button>
      </FilterGroup>,
    );
    expect(
      screen.getByRole("button", { name: "Clear filters" }),
    ).toBeDisabled();
  });

  it("provides a shared container appearance", () => {
    withSharedStyles(() => {
      render(<FilterGroup as="section" aria-label="Filters" />);
      const style = getComputedStyle(screen.getByRole("region"));
      expect(style.backgroundColor).toBe("rgb(255, 255, 255)");
      expect(style.borderStyle).toBe("solid");
      expect(style.minWidth).toBe("0px");
      expect(style.padding).toBe("16px");
    });
  });

  it("renders both native containers on the server", () => {
    const markup = renderToStaticMarkup(
      <>
        <FilterGroup as="section" aria-label="Public filters">
          Search
        </FilterGroup>
        <FilterGroup as="fieldset">
          <legend>Admin filters</legend>
        </FilterGroup>
      </>,
    );
    const document = new DOMParser().parseFromString(markup, "text/html");
    expect(document.querySelector("section")?.getAttribute("aria-label")).toBe(
      "Public filters",
    );
    expect(document.querySelector("fieldset > legend")?.textContent).toBe(
      "Admin filters",
    );
  });
});
