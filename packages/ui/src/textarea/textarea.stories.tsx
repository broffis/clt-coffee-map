import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { fn } from "storybook/test";
import { Textarea } from "./textarea.component";

const meta = {
  component: Textarea,
  args: {
    label: "Details",
    name: "details",
    required: true,
    onChange: fn(),
  },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: "24rem" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Textarea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithHelp: Story = {
  args: { helpText: "Describe the shop or correction." },
};
export const Invalid: Story = {
  args: {
    helpText: "Describe the shop or correction.",
    error: "Enter details.",
  },
};
export const Disabled: Story = {
  args: { disabled: true, defaultValue: "Example details" },
};
export const Controlled: Story = {
  render: function ControlledStory(args) {
    const [value, setValue] = useState("");
    return (
      <Textarea
        {...args}
        value={value}
        onChange={(event) => {
          args.onChange?.(event);
          setValue(event.target.value);
        }}
      />
    );
  },
};
