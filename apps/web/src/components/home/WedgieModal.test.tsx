import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

const toast = vi.fn();
vi.mock("~/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

vi.mock("~/components/shared/ShareButtons", () => ({
  ShareButtons: ({ url, title }: { url: string; title: string }) => (
    <div data-testid="share-buttons" data-url={url} data-title={title} />
  ),
}));

const reportMutate = vi.fn();
vi.mock("~/trpc/react", () => ({
  useTRPC: () => ({
    report: {
      create: { mutationOptions: () => ({ mutationFn: reportMutate }) },
    },
  }),
}));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useMutation: ({ mutationFn }: { mutationFn: unknown }) => ({
    mutate: mutationFn,
    isPending: false,
    isError: false,
  }),
}));

vi.mock("./CourtPositionDiagram", () => ({
  CourtPositionDiagram: () => <div data-testid="court-diagram" />,
}));

const { WedgieModal } = await import("./WedgieModal");

const noop = vi.fn();

const baseWedgie = {
  id: 1,
  number: 42,
  playerName: "LeBron",
  teamName: "Lakers",
  teamAgainstName: "Celtics",
  seasonName: "2025/26",
  wedgieDate: "2026-01-15T20:00:00.000Z",
  position: { x: 0.5, y: 0.6 },
  videoUrl: { youtube: "https://www.youtube.com/watch?v=abcdefghijk&t=30" },
  types: [{ name: "clutch" }],
  createdAt: "",
  updatedAt: "",
  gameName: "",
  shoutouts: [],
} as unknown as Parameters<typeof WedgieModal>[0]["wedgie"];

let writeText = vi.fn<(text: string) => Promise<void>>();
function setClipboard(impl: (text: string) => Promise<void>) {
  writeText = vi.fn(impl);
  Object.assign(navigator, { clipboard: { writeText } });
}

describe("WedgieModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setClipboard(() => Promise.resolve());
    Object.defineProperty(window, "location", {
      writable: true,
      value: { origin: "https://wedgietracker.test" },
    });
  });

  describe("rendering", () => {
    it("shows player, teams, type, and number", () => {
      render(<WedgieModal wedgie={baseWedgie} isOpen onClose={noop} />);

      // "LeBron" / "Lakers" appear in both the sr-only DialogTitle and the
      // visible info panel — use *AllBy* to confirm presence in either.
      expect(screen.getAllByText("LeBron").length).toBeGreaterThan(0);
      expect(screen.getByText("Lakers")).toBeInTheDocument(); // visible <span>
      expect(screen.getAllByText(/vs Celtics/).length).toBeGreaterThan(0);
      expect(screen.getByText("clutch")).toBeInTheDocument();
      expect(screen.getByText("42")).toBeInTheDocument();
    });

    it("says the video is not available when videoUrl is null", () => {
      const wedgie = { ...baseWedgie, videoUrl: null };
      render(<WedgieModal wedgie={wedgie} isOpen onClose={noop} />);
      expect(
        screen.getByText("Video not available at the moment"),
      ).toBeInTheDocument();
    });

    it("does not render when closed", () => {
      render(<WedgieModal wedgie={baseWedgie} isOpen={false} onClose={noop} />);
      expect(screen.queryByText("LeBron")).not.toBeInTheDocument();
    });

    it("hides 'vs <opponent>' in the visible panel when opponent contains 'Unknown'", () => {
      const wedgie = { ...baseWedgie, teamAgainstName: "Unknown Team" };
      render(<WedgieModal wedgie={wedgie} isOpen onClose={noop} />);
      // The sr-only DialogTitle still includes the opponent for screen
      // readers; the visible Teams row should drop the "vs ..." suffix.
      const lakersSpan = screen.getByText("Lakers");
      const teamsParagraph = lakersSpan.parentElement!;
      expect(teamsParagraph.textContent).not.toMatch(/Unknown/);
    });
  });

  describe("shoutouts", () => {
    it("links each handle to its X profile", () => {
      const wedgie = { ...baseWedgie, shoutouts: ["nodunks", "fan_1"] };
      render(<WedgieModal wedgie={wedgie} isOpen onClose={noop} />);

      expect(
        screen.getByRole("link", { name: "@nodunks" }).getAttribute("href"),
      ).toBe("https://x.com/nodunks");
      expect(
        screen.getByRole("link", { name: "@fan_1" }).getAttribute("href"),
      ).toBe("https://x.com/fan_1");
    });

    it("hides the row when there are no shoutouts", () => {
      render(<WedgieModal wedgie={baseWedgie} isOpen onClose={noop} />);
      expect(screen.queryByText("Shoutout")).not.toBeInTheDocument();
    });
  });

  describe("report wrong info", () => {
    const openChallenge = () => {
      render(<WedgieModal wedgie={baseWedgie} isOpen onClose={noop} />);
      fireEvent.click(
        screen.getByRole("button", { name: /report wrong info/i }),
      );
    };

    it("sends the ticked fields with a note each", () => {
      openChallenge();
      // Step 1 is just the list: nothing to send yet, and Next waits for a tick.
      expect(
        screen.queryByRole("button", { name: /send challenge/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("group", { name: "What did we get wrong?" }),
      ).toBeInTheDocument();
      expect(screen.getByText("We have LeBron")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

      fireEvent.click(screen.getByRole("checkbox", { name: "Type" }));
      fireEvent.click(screen.getByRole("checkbox", { name: "Player" }));
      expect(screen.getByRole("checkbox", { name: "Player" })).toBeChecked();
      fireEvent.click(screen.getByRole("button", { name: "Next, 2 picked" }));

      // Questions follow the list's order, not the tick order.
      const questions = screen.getAllByRole("heading", { level: 3 });
      expect(questions.map((q) => q.textContent)).toEqual([
        "You're challenging",
        "Who was it?",
        "What kind was it?",
      ]);
      expect(
        screen.getByRole("heading", { name: "Who was it?" }),
      ).toHaveFocus();
      fireEvent.change(screen.getByLabelText("Who was it?"), {
        target: { value: "  it was Bronny  " },
      });
      fireEvent.click(screen.getByRole("button", { name: /send challenge/i }));

      expect(reportMutate).toHaveBeenCalledWith({
        wedgieId: 1,
        items: [
          { field: "player", note: "it was Bronny" },
          { field: "type", note: undefined },
        ],
        website: undefined,
      });
    });

    it("keeps ticks and notes across Change", () => {
      openChallenge();
      fireEvent.click(screen.getByRole("checkbox", { name: "Player" }));
      fireEvent.click(screen.getByRole("checkbox", { name: "Date" }));
      fireEvent.click(screen.getByRole("button", { name: "Next, 2 picked" }));
      fireEvent.change(screen.getByLabelText("When was it?"), {
        target: { value: "the 14th" },
      });

      fireEvent.click(screen.getByRole("button", { name: /change/i }));
      const player = screen.getByRole("checkbox", { name: "Player" });
      expect(player).toHaveFocus();
      expect(player).toBeChecked();
      expect(screen.getByRole("checkbox", { name: "Date" })).toBeChecked();

      fireEvent.click(player);
      fireEvent.click(screen.getByRole("button", { name: "Next, 1 picked" }));
      expect(
        screen.queryByRole("heading", { name: "Who was it?" }),
      ).not.toBeInTheDocument();
      expect(screen.getByLabelText("When was it?")).toHaveValue("the 14th");
      expect(
        screen.getByRole("heading", { name: "When was it?" }),
      ).toHaveFocus();
      fireEvent.click(screen.getByRole("button", { name: /send challenge/i }));

      expect(reportMutate).toHaveBeenLastCalledWith({
        wedgieId: 1,
        items: [{ field: "date", note: "the 14th" }],
        website: undefined,
      });
    });
  });

  describe("video source selection", () => {
    it("converts a YouTube watch URL to an embed URL preserving start time", () => {
      render(<WedgieModal wedgie={baseWedgie} isOpen onClose={noop} />);
      const iframe = screen.getByTitle<HTMLIFrameElement>("Video player");
      expect(iframe.src).toBe(
        "https://www.youtube.com/embed/abcdefghijk?start=30",
      );
    });

    it("does not play a Cloudinary-only video and says it is not available", () => {
      const wedgie = {
        ...baseWedgie,
        videoUrl: { hosted: "https://cdn/example.mp4" },
      };
      render(<WedgieModal wedgie={wedgie} isOpen onClose={noop} />);
      expect(screen.queryByTitle("Video player")).not.toBeInTheDocument();
      expect(
        screen.getByText("Video not available at the moment"),
      ).toBeInTheDocument();
    });

    it("appends 'embed' for instagram URLs", () => {
      const wedgie = {
        ...baseWedgie,
        videoUrl: { instagram: "https://instagram.com/p/xyz/" },
      };
      render(<WedgieModal wedgie={wedgie} isOpen onClose={noop} />);
      const iframe = screen.getByTitle<HTMLIFrameElement>("Video player");
      expect(iframe.src).toBe("https://instagram.com/p/xyz/embed");
    });

    it("clicking the NoDunks tab switches the iframe source", () => {
      const wedgie = {
        ...baseWedgie,
        videoUrl: {
          youtube: "https://www.youtube.com/watch?v=abcdefghijk",
          youtubeNoDunks: "https://www.youtube.com/watch?v=zzzzzzzzzzz",
        },
      };
      render(<WedgieModal wedgie={wedgie} isOpen onClose={noop} />);

      fireEvent.click(screen.getByRole("button", { name: "NoDunks" }));

      const iframe = screen.getByTitle<HTMLIFrameElement>("Video player");
      expect(iframe.src).toBe("https://www.youtube.com/embed/zzzzzzzzzzz");
    });
  });

  describe("copy link", () => {
    it("writes the share URL to the clipboard and toasts on success", async () => {
      render(<WedgieModal wedgie={baseWedgie} isOpen onClose={noop} />);

      fireEvent.click(screen.getByRole("button", { name: /copy link/i }));
      await Promise.resolve();
      await Promise.resolve();

      expect(writeText).toHaveBeenCalledWith(
        "https://wedgietracker.test/all-wedgies?season=2025-26&wedgie=42",
      );
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Link copied!" }),
      );
    });

    it("logs and does not toast when clipboard rejects", async () => {
      const errorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);
      setClipboard(() => Promise.reject(new Error("denied")));

      render(<WedgieModal wedgie={baseWedgie} isOpen onClose={noop} />);
      fireEvent.click(screen.getByRole("button", { name: /copy link/i }));
      await new Promise((r) => setTimeout(r, 0));

      expect(toast).not.toHaveBeenCalled();
      expect(errorSpy).toHaveBeenCalled();
      errorSpy.mockRestore();
    });
  });

  describe("navigation", () => {
    it("calls onPrevious / onNext when their guards are true", () => {
      const onPrevious = vi.fn();
      const onNext = vi.fn();
      render(
        <WedgieModal
          wedgie={baseWedgie}
          isOpen
          onClose={noop}
          onPrevious={onPrevious}
          onNext={onNext}
          hasPrevious
          hasNext
        />,
      );

      // The arrow buttons have no accessible name; they're the last two
      // buttons in the document. Use screen so we cross the Radix portal.
      const buttons = screen.getAllByRole("button");
      fireEvent.click(buttons[buttons.length - 2]!);
      fireEvent.click(buttons[buttons.length - 1]!);

      expect(onPrevious).toHaveBeenCalledOnce();
      expect(onNext).toHaveBeenCalledOnce();
    });

    it("does not call onPrevious / onNext when their guards are false", () => {
      const onPrevious = vi.fn();
      const onNext = vi.fn();
      render(
        <WedgieModal
          wedgie={baseWedgie}
          isOpen
          onClose={noop}
          onPrevious={onPrevious}
          onNext={onNext}
        />,
      );

      const buttons = screen.getAllByRole("button");
      fireEvent.click(buttons[buttons.length - 2]!);
      fireEvent.click(buttons[buttons.length - 1]!);

      expect(onPrevious).not.toHaveBeenCalled();
      expect(onNext).not.toHaveBeenCalled();
    });
  });

  describe("share section", () => {
    it("passes the correct share URL and title to ShareButtons", () => {
      render(<WedgieModal wedgie={baseWedgie} isOpen onClose={noop} />);
      const share = screen.getByTestId("share-buttons");
      expect(share.getAttribute("data-url")).toBe(
        "/all-wedgies?season=2025-26&wedgie=42",
      );
      expect(share.getAttribute("data-title")).toContain("LeBron");
    });
  });
});
