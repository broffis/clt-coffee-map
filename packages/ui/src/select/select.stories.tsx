import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { fn } from "storybook/test";
import { Select } from "./select.component";

const meta = {
  component: Select,
  args: {
    label: "Shop type",
    name: "type",
    required: true,
    defaultValue: "",
    onChange: fn(),
    children: (
      <>
        <option value="" disabled>
          Choose a type
        </option>
        <option value="cafe">Cafe</option>
        <option value="bakery">Bakery</option>
      </>
    ),
  },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: "24rem" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithHelp: Story = {
  args: { helpText: "Choose the shop's primary type." },
};
export const Invalid: Story = {
  args: {
    helpText: "Choose the shop's primary type.",
    error: "Select a shop type.",
  },
};
export const Disabled: Story = {
  args: { disabled: true, defaultValue: "cafe" },
};
export const Controlled: Story = {
  render: function ControlledStory(args) {
    const [value, setValue] = useState("");
    return (
      <Select
        {...args}
        defaultValue={undefined}
        value={value}
        onChange={(event) => {
          args.onChange?.(event);
          setValue(event.target.value);
        }}
      />
    );
  },
};
