import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ClassificationReview } from "../src/classification/ClassificationReview";
import {
  confirmClassification,
  loadClassificationReview,
  requestClassificationCutover,
  retryClassificationRegeneration,
} from "../src/classification/classification-client";

describe("classification review UI", () => {
  it.each([
    null,
    { shops: [] },
    { shops: [], locations: [] },
    { shops: [], locations: [], reviews: null },
  ])("rejects incomplete review responses", async (body) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(body));
    await expect(loadClassificationReview()).rejects.toThrow("invalid data");
  });

  it.each([
    { shops: [null], locations: [], reviews: [] },
    {
      shops: [
        {
          id: "s1",
          draft: null,
          fingerprint: "a".repeat(64),
          suggestedType: null,
        },
      ],
      locations: [],
      reviews: [],
    },
    {
      shops: [],
      locations: [
        {
          id: "l1",
          shopId: "s1",
          draft: { address: "bad" },
          fingerprint: "b".repeat(64),
          suggestedFormat: null,
        },
      ],
      reviews: [],
    },
    {
      shops: [],
      locations: [],
      reviews: [{ kind: "invalid", id: "s1", fingerprint: "a".repeat(64) }],
    },
  ])("rejects malformed review records", async (body) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(body));
    await expect(loadClassificationReview()).rejects.toThrow("invalid data");
  });

  it("loads valid review records including structured location addresses", async () => {
    const body = {
      shops: [
        {
          id: "s1",
          fingerprint: "a".repeat(64),
          draft: { name: "Bean", type: "roaster" },
          suggestedType: "cafe",
        },
      ],
      locations: [
        {
          id: "l1",
          shopId: "s1",
          fingerprint: "b".repeat(64),
          draft: {
            format: "mobile",
            address: {
              streetLine1: "Main St",
              streetLine2: null,
              postalCode: "28202",
            },
          },
          suggestedFormat: "mobile",
        },
      ],
      reviews: [{ kind: "shop", id: "s1", fingerprint: "a".repeat(64) }],
    };
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(body));
    await expect(loadClassificationReview()).resolves.toEqual(body);
  });

  it.each([
    {
      shops: [
        {
          id: "s1",
          fingerprint: "a".repeat(64),
          draft: { name: "Bean", type: "invalid" },
          suggestedType: null,
        },
      ],
      locations: [],
      reviews: [],
    },
    {
      shops: [
        {
          id: "s1",
          fingerprint: "a".repeat(64),
          draft: { name: "Bean" },
          suggestedType: "invalid",
        },
      ],
      locations: [],
      reviews: [],
    },
    {
      shops: [],
      locations: [
        {
          id: "l1",
          shopId: "s1",
          fingerprint: "b".repeat(64),
          draft: { format: "invalid" },
          suggestedFormat: null,
        },
      ],
      reviews: [],
    },
    {
      shops: [],
      locations: [
        {
          id: "l1",
          shopId: "s1",
          fingerprint: "b".repeat(64),
          draft: {},
          suggestedFormat: "invalid",
        },
      ],
      reviews: [],
    },
    {
      shops: [],
      locations: [
        {
          id: "l1",
          shopId: "s1",
          fingerprint: "b".repeat(64),
          draft: {
            address: {
              streetLine1: null,
              streetLine2: null,
              postalCode: 28202,
            },
          },
          suggestedFormat: null,
        },
      ],
      reviews: [],
    },
  ])("rejects invalid classification review values", async (body) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(body));
    await expect(loadClassificationReview()).rejects.toThrow("invalid data");
  });

  it.each([
    [200, true],
    [409, false],
    [503, false],
  ])(
    "handles confirmation HTTP %s without reporting false success",
    async (status, ok) => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        Response.json(status === 200 ? { ok: true } : {}, { status }),
      );
      const result = await confirmClassification(
        "shop",
        "s1",
        "cafe",
        "a".repeat(64),
      );
      expect(result.ok).toBe(ok);
      if (!result.ok)
        expect(result.message).toMatch(
          status === 409 ? /Records changed/ : /outcome is uncertain/,
        );
    },
  );

  it("does not claim confirmation if the success response is malformed", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({}));
    expect(
      await confirmClassification("shop", "s1", "cafe", "a".repeat(64)),
    ).toMatchObject({
      ok: false,
      message: expect.stringMatching(/outcome is uncertain/),
    });
  });

  it("reports lost confirmation and regeneration responses", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Offline"));
    expect(
      await confirmClassification("shop", "s1", "cafe", "a".repeat(64)),
    ).toMatchObject({
      ok: false,
      message: expect.stringMatching(/outcome is uncertain/),
    });
    expect(await retryClassificationRegeneration()).toMatchObject({
      ok: false,
    });

    expect(
      await requestClassificationCutover("apply", "a".repeat(64)),
    ).toMatchObject({
      ok: false,
      message:
        "Cutover outcome is uncertain. Check saved classifications before retrying.",
    });
    expect(await requestClassificationCutover("preview")).toMatchObject({
      ok: false,
    });
  });

  it.each([
    new Response(JSON.stringify({ error: "unavailable" }), { status: 503 }),
    Response.json({ unexpected: true }),
  ])("treats ambiguous apply responses as uncertain", async (response) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(response);
    expect(
      await requestClassificationCutover("apply", "a".repeat(64)),
    ).toMatchObject({
      ok: false,
      message: expect.stringMatching(/outcome is uncertain/i),
    });
  });

  it("requires a committed acknowledgement for apply", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({
        shopCount: 1,
        locationCount: 1,
        issues: [],
        token: "a".repeat(64),
      }),
    );
    expect(
      await requestClassificationCutover("apply", "a".repeat(64), "manual"),
    ).toMatchObject({
      ok: false,
      message: expect.stringMatching(/outcome is uncertain/),
    });
  });

  it("recovers the UI if a cutover request rejects", async () => {
    render(
      <ClassificationReview
        load={vi.fn(async () => ({ shops: [], locations: [], reviews: [] }))}
        confirm={vi.fn()}
        cutover={vi.fn(async () => {
          throw new Error("Offline");
        })}
      />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Preview cutover" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "could not be previewed",
    );
    expect(
      screen.getByRole("button", { name: "Preview cutover" }),
    ).toBeEnabled();
  });

  it.each([{}, { ok: false }])(
    "does not accept an invalid regeneration acknowledgement",
    async (body) => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(body));
      expect(await retryClassificationRegeneration()).toMatchObject({
        ok: false,
      });
    },
  );

  it.each([
    { shopCount: -1, locationCount: 0, issues: [], token: "a".repeat(64) },
    { shopCount: 0, locationCount: -1, issues: [], token: "a".repeat(64) },
    {
      shopCount: 0,
      locationCount: 0,
      issues: [{ reason: "unreviewed" }],
      token: "a".repeat(64),
    },
  ])("rejects invalid successful cutover data", async (body) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(body));
    expect(await requestClassificationCutover("preview")).toMatchObject({
      ok: false,
      message: "The cutover returned invalid data.",
    });
  });

  it("reports stale previews without offering to apply", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({ error: "stale-preview" }, { status: 409 }),
    );
    expect(
      await requestClassificationCutover("apply", "a".repeat(64)),
    ).toMatchObject({
      ok: false,
      message: "Records changed since preview. Preview again.",
    });
  });

  it("keeps load failures visible and does not show a review table", async () => {
    render(
      <ClassificationReview
        load={vi.fn(async () => {
          throw new Error("Review is unavailable.");
        })}
        confirm={vi.fn()}
        cutover={vi.fn()}
      />,
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Review is unavailable.",
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load review" })).toBeEnabled();
  });

  it("warns that cutover depends on public and recovery verification", async () => {
    render(
      <ClassificationReview
        load={vi.fn(async () => ({ shops: [], locations: [], reviews: [] }))}
        confirm={vi.fn()}
        cutover={vi.fn()}
      />,
    );
    expect(
      await screen.findByText(/Do not apply until the new public discovery/),
    ).toBeVisible();
  });

  it("reports saved cutover changes when regeneration fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json(
        { error: "public-update-pending", committed: true },
        { status: 503 },
      ),
    );
    expect(await requestClassificationCutover("apply", "a".repeat(64))).toEqual(
      {
        ok: false,
        message:
          "Classification changes were saved, but public regeneration failed. Retry regeneration without applying cutover again.",
        regenerationPending: true,
      },
    );
  });

  it("reports explicitly pending manual public output after a successful cutover", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({
        shopCount: 1,
        locationCount: 2,
        token: "a".repeat(64),
        issues: [],
        committed: true,
        publicUpdatePending: true,
      }),
    );
    expect(
      await requestClassificationCutover("apply", "a".repeat(64), "manual"),
    ).toMatchObject({
      ok: true,
      publicUpdatePending: true,
    });
    expect(fetch).toHaveBeenCalledWith(
      "/api/admin/classification-cutover",
      expect.objectContaining({
        body: JSON.stringify({
          phase: "apply",
          token: "a".repeat(64),
          regenerationMode: "manual",
        }),
      }),
    );
  });

  it("retries regeneration without applying the cutover again", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ ok: true }));
    expect(await retryClassificationRegeneration()).toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledWith(
      "/api/admin/classification-cutover",
      expect.objectContaining({
        body: JSON.stringify({ phase: "regenerate" }),
      }),
    );
  });

  it("offers regeneration-only retry after a saved apply", async () => {
    const cutover = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        shopCount: 1,
        locationCount: 1,
        issues: [],
        token: "a".repeat(64),
      })
      .mockResolvedValueOnce({
        ok: false,
        message: "Changes saved; regeneration pending.",
        regenerationPending: true,
      });
    const regenerate = vi.fn(async () => ({ ok: true as const }));
    render(
      <ClassificationReview
        load={vi.fn(async () => ({ shops: [], locations: [], reviews: [] }))}
        confirm={vi.fn()}
        cutover={cutover}
        regenerate={regenerate}
      />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Preview cutover" }),
    );
    fireEvent.click(
      await screen.findByRole("checkbox", {
        name: "I have stopped all writers and will rebuild public output after cutover.",
      }),
    );
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Apply classification cutover",
      }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Retry public regeneration" }),
    );
    expect(
      await screen.findByText(
        "Public regeneration requested. Verify the public deployment before removing migration code.",
      ),
    ).toBeVisible();
    expect(regenerate).toHaveBeenCalledOnce();
    expect(cutover).toHaveBeenCalledTimes(2);
  });

  it("marks saved confirmations and preserves other unsaved choices", async () => {
    const initial = {
      shops: [
        {
          id: "s1",
          draft: { name: "Bean" },
          fingerprint: "a".repeat(64),
          suggestedType: "cafe" as const,
        },
      ],
      locations: [
        {
          id: "l1",
          shopId: "s1",
          draft: { address: null },
          fingerprint: "b".repeat(64),
          suggestedFormat: "mobile" as const,
        },
      ],
      reviews: [],
    };
    const saved = {
      ...initial,
      shops: [
        { ...initial.shops[0], draft: { name: "Bean", type: "cafe" as const } },
      ],
      reviews: [
        { kind: "shop" as const, id: "s1", fingerprint: "a".repeat(64) },
      ],
    };
    const load = vi
      .fn()
      .mockResolvedValueOnce(initial)
      .mockResolvedValue(saved);
    render(
      <ClassificationReview
        load={load}
        confirm={vi.fn(async () => ({ ok: true as const }))}
        cutover={vi.fn()}
      />,
    );
    await screen.findByRole("rowheader", { name: "Bean" });
    fireEvent.change(screen.getByLabelText("Location l1 format"), {
      target: { value: "brick-and-mortar" },
    });
    const button = screen.getByRole("button", { name: "Confirm shop s1" });
    expect(button).toHaveTextContent(/^Confirm$/);
    fireEvent.click(button);
    const confirmedButton = await screen.findByRole("button", {
      name: "Confirmed shop s1",
    });
    expect(confirmedButton).toBeDisabled();
    expect(confirmedButton).toHaveTextContent(/^Confirmed$/);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Classification confirmed.",
    );
    expect(screen.getByLabelText("Location l1 format")).toHaveValue(
      "brick-and-mortar",
    );
    fireEvent.change(screen.getByLabelText("Shop s1 type"), {
      target: { value: "bakery" },
    });
    expect(
      screen.getByRole("button", { name: "Confirm shop s1" }),
    ).toBeEnabled();
  });

  it("only marks current saved reviews as confirmed after loading", async () => {
    render(
      <ClassificationReview
        load={vi.fn(async () => ({
          shops: [
            {
              id: "s1",
              draft: { name: "Bean", type: "cafe" as const },
              fingerprint: "a".repeat(64),
              suggestedType: null,
            },
          ],
          locations: [
            {
              id: "l1",
              shopId: "s1",
              draft: { format: "mobile" as const },
              fingerprint: "b".repeat(64),
              suggestedFormat: null,
            },
          ],
          reviews: [
            { kind: "shop" as const, id: "s1", fingerprint: "c".repeat(64) },
            {
              kind: "location" as const,
              id: "l1",
              fingerprint: "b".repeat(64),
            },
          ],
        }))}
        confirm={vi.fn()}
        cutover={vi.fn()}
      />,
    );
    expect(
      await screen.findByRole("button", { name: "Confirmed location l1" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Confirm shop s1" }),
    ).toBeEnabled();
  });

  it("identifies each location by its parent shop even without an address", async () => {
    render(
      <ClassificationReview
        load={vi.fn(async () => ({
          shops: [
            {
              id: "s1",
              draft: { name: "Bean" },
              fingerprint: "a".repeat(64),
              suggestedType: null,
            },
          ],
          locations: [
            {
              id: "l1",
              shopId: "s1",
              draft: { address: null },
              fingerprint: "b".repeat(64),
              suggestedFormat: null,
            },
          ],
          reviews: [],
        }))}
        confirm={vi.fn()}
        cutover={vi.fn()}
      />,
    );
    const row = (await screen.findByText("l1")).closest("tr");
    expect(row).toHaveTextContent("Bean");
  });

  it("preserves preview blockers returned with HTTP 422", async () => {
    const issues = [
      { kind: "shop", id: "s1", reason: "unreviewed" },
      { kind: "location", id: "l1", reason: "stale" },
    ];
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json(
        { error: "classification-review-incomplete", issues },
        { status: 422 },
      ),
    );
    expect(await requestClassificationCutover("preview")).toEqual({
      ok: false,
      message:
        "Cutover is blocked. Resolve the review issues below, then preview again.",
      issues,
    });
  });

  it("recognizes a valid successful preview response", async () => {
    const details = {
      shopCount: 1,
      locationCount: 2,
      issues: [],
      token: "a".repeat(64),
    };
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(details));
    expect(await requestClassificationCutover("preview")).toEqual({
      ok: true,
      ...details,
    });
  });

  it("shows blocked records without offering apply", async () => {
    render(
      <ClassificationReview
        load={vi.fn(async () => ({ shops: [], locations: [], reviews: [] }))}
        confirm={vi.fn()}
        cutover={vi.fn(async () => ({
          ok: false as const,
          message: "Cutover is blocked.",
          issues: [
            { kind: "shop" as const, id: "s1", reason: "unreviewed" as const },
            { kind: "location" as const, id: "l1", reason: "stale" as const },
          ],
        }))}
      />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Preview cutover" }),
    );
    expect(
      await screen.findByText("Shop s1: confirm its classification."),
    ).toBeVisible();
    expect(
      screen.getByText(
        "Location l1: changed since confirmation; review and confirm again.",
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Apply classification cutover" }),
    ).not.toBeInTheDocument();
  });

  it("rejects malformed successful preview data", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({
        shopCount: "one",
        locationCount: 0,
        issues: [],
        token: "invalid",
      }),
    );
    expect(await requestClassificationCutover("preview")).toEqual({
      ok: false,
      message: "The cutover returned invalid data.",
    });
  });
  it("reports unauthenticated and unavailable review services", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "unauthenticated" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await expect(loadClassificationReview()).rejects.toThrow(
      "session could not be verified",
    );
    vi.restoreAllMocks();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "unavailable" }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await expect(loadClassificationReview()).rejects.toThrow(
      "Classification review is unavailable",
    );
  });
  it("loads and confirms shop and location classifications", async () => {
    const load = vi.fn(
      async () =>
        ({
          shops: [
            {
              id: "s1",
              draft: {
                name: "Bean",
                type: undefined,
                links: null,
                sources: null,
              },
              published: null,
              fingerprint: "a".repeat(64),
              suggestedType: "cafe" as const,
            },
          ],
          locations: [
            {
              id: "l1",
              shopId: "s1",
              draft: {
                regionId: "region-1",
                cityId: "city-1",
                neighborhoodId: null,
                type: "mobile coffee",
                coordinates: null,
                address: {
                  streetLine1: "123 Main Street",
                  streetLine2: null,
                  postalCode: "28202",
                },
                links: null,
                hoursInfoUrl: null,
                regularHours: null,
                roasters: null,
                coffeeOptions: null,
                nonCoffeeDrinks: null,
                food: null,
                sources: null,
              },
              published: null,
              fingerprint: "b".repeat(64),
              suggestedFormat: "mobile" as const,
            },
          ],
          reviews: [],
        }) as const,
    );
    const confirm = vi.fn(async () => ({ ok: true as const }));
    render(
      <ClassificationReview load={load} confirm={confirm} cutover={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Load review" }));
    expect(
      await screen.findByRole("rowheader", { name: "Bean" }),
    ).toBeVisible();
    expect(screen.getByText("123 Main Street, 28202")).toBeVisible();
    expect(screen.getByText("Suggested: cafe")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Confirm shop s1" }));
    expect(confirm).toHaveBeenCalledWith("shop", "s1", "cafe", "a".repeat(64));
  });

  it.each([null, { streetLine1: null, streetLine2: null, postalCode: null }])(
    "uses the location ID when no address text is available",
    async (address) => {
      render(
        <ClassificationReview
          load={vi.fn(async () => ({
            shops: [],
            locations: [
              {
                id: "list-only-location",
                shopId: "s1",
                draft: { address },
                fingerprint: "b".repeat(64),
                suggestedFormat: null,
              },
            ],
            reviews: [],
          }))}
          confirm={vi.fn()}
          cutover={vi.fn()}
        />,
      );
      expect(await screen.findByText("list-only-location")).toBeVisible();
    },
  );

  it("requires a manual value and refreshes stale reviews", async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce({
        shops: [
          {
            id: "s1",
            draft: { name: "Bean", links: null, sources: null },
            published: null,
            fingerprint: "a".repeat(64),
            suggestedType: null,
          },
        ],
        locations: [],
        reviews: [],
      })
      .mockResolvedValue({
        shops: [],
        locations: [],
        reviews: [],
      });
    const confirm = vi.fn(async () => ({
      ok: false,
      message: "Records changed. Reload the review.",
    }));
    render(
      <ClassificationReview load={load} confirm={confirm} cutover={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Load review" }));
    await screen.findByRole("rowheader", { name: "Bean" });
    const select = screen.getByLabelText("Shop s1 type");
    expect((select as HTMLSelectElement).value).toBe("");
    fireEvent.change(select, { target: { value: "bakery" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm shop s1" }));
    expect(confirm).toHaveBeenCalledWith(
      "shop",
      "s1",
      "bakery",
      "a".repeat(64),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Records changed. Reload the review.",
    );
  });

  it.each([false, true])(
    "keeps manual refresh instructions visible after apply (reload fails: %s)",
    async (reloadFails) => {
      const cutover = vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          shopCount: 2,
          locationCount: 3,
          issues: [],
          token: "a".repeat(64),
        })
        .mockResolvedValueOnce({
          ok: true,
          shopCount: 2,
          locationCount: 3,
          issues: [],
          token: "a".repeat(64),
          publicUpdatePending: true,
        });
      const load = vi
        .fn()
        .mockResolvedValue({ shops: [], locations: [], reviews: [] });
      if (reloadFails) {
        load
          .mockResolvedValueOnce({ shops: [], locations: [], reviews: [] })
          .mockRejectedValueOnce(new Error("Review reload failed."));
      }
      render(
        <ClassificationReview
          load={load}
          confirm={vi.fn()}
          cutover={cutover}
        />,
      );
      await screen.findByText("No shops need review.");
      fireEvent.click(screen.getByRole("button", { name: "Preview cutover" }));
      expect(await screen.findByText(/2 shop records/i)).toBeVisible();
      expect(
        screen.getByRole("button", { name: "Apply classification cutover" }),
      ).toBeDisabled();
      fireEvent.click(
        screen.getByRole("checkbox", {
          name: "I have stopped all writers and will rebuild public output after cutover.",
        }),
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Apply classification cutover" }),
      );
      expect(cutover).toHaveBeenCalledWith("apply", "a".repeat(64), "manual");
      expect(
        await screen.findByText(
          /Classification changes were saved\. Public output is pending/,
        ),
      ).toBeVisible();
      expect(
        screen.queryByRole("button", { name: "Retry public regeneration" }),
      ).not.toBeInTheDocument();
    },
  );
});
