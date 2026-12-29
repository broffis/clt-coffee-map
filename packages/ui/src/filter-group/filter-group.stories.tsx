import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { Button } from "../button/button.component";
import { Checkbox } from "../checkbox/checkbox.component";
import { Select } from "../select/select.component";
import { FilterGroup } from "./filter-group.component";

const meta = {
  component: FilterGroup,
  args: { as: "section" },
} satisfies Meta<typeof FilterGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PublicSection: Story = {
  render: function PublicSectionStory() {
    const [search, setSearch] = useState("");
    const [cafe, setCafe] = useState(false);
    return (
      <FilterGroup as="section" aria-labelledby="public-filter-heading">
        <h2 id="public-filter-heading">Find a coffee shop</h2>
        <label>
          Search
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <fieldset>
          <legend>Shop type</legend>
          <Checkbox
            label="Cafe"
            checked={cafe}
            onChange={(event) => setCafe(event.target.checked)}
          />
        </fieldset>
        <p>
          Search: {search || "All"}; cafe: {cafe ? "Yes" : "No"}
        </p>
      </FilterGroup>
    );
  },
};

export const AdminFieldset: Story = {
  render: function AdminFieldsetStory() {
    const [status, setStatus] = useState("");
    return (
      <FilterGroup as="fieldset">
        <legend>Filter shops and locations</legend>
        <Select
          label="Shop status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="">All statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </Select>
        <Button onClick={() => setStatus("")}>Clear filters</Button>
      </FilterGroup>
    );
  },
};
