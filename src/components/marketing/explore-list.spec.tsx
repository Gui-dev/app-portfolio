import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ProfileCard } from "@/lib/db/schema";
import { ExploreList } from "./explore-list";

function makeCard(overrides: Partial<ProfileCard> = {}): ProfileCard {
	return {
		slug: "marina-souza",
		fullName: "Marina Souza",
		headline: "Engenheira de Software",
		monogramStyle: "gradient",
		skills: ["TypeScript", "React"],
		...overrides,
	};
}

describe("ExploreList", () => {
	it("should show the empty state and the first page label", () => {
		render(<ExploreList items={[]} page={1} totalPages={1} />);

		expect(
			screen.getByText("Nenhum portfólio publicado ainda. Volte em breve!"),
		).toBeInTheDocument();
		expect(screen.getByText("Página 1 de 1")).toBeInTheDocument();
		expect(screen.queryByRole("navigation", { name: "Paginação" })).not.toBeInTheDocument();
	});

	it("should render cards with their skills and fallback name", () => {
		render(
			<ExploreList
				items={[
					makeCard({
						skills: ["TypeScript", "React", "Node.js", "PostgreSQL"],
					}),
					makeCard({ slug: "sem-nome", fullName: null, headline: null, skills: [] }),
				]}
				page={1}
				totalPages={1}
			/>,
		);

		const first = screen.getByRole("link", { name: /Marina Souza/ });
		expect(first).toHaveAttribute("href", "/marina-souza");
		expect(screen.getByText("Engenheira de Software")).toBeInTheDocument();
		expect(screen.getByText("TypeScript")).toBeInTheDocument();
		expect(screen.getByText("Node.js")).toBeInTheDocument();
		expect(screen.queryByText("PostgreSQL")).not.toBeInTheDocument();
		expect(screen.getByText("Perfil FolioCraft")).toBeInTheDocument();
	});

	it("should link forward from the first page without a previous link", () => {
		render(<ExploreList items={[makeCard()]} page={1} totalPages={3} />);

		const nav = screen.getByRole("navigation", { name: "Paginação" });
		expect(within(nav).getAllByRole("link")).toHaveLength(1);
		expect(within(nav).getByRole("link", { name: "Página 2" })).toHaveAttribute(
			"href",
			"/explore/page/2",
		);
		expect(screen.getByText("Página 1 de 3")).toBeInTheDocument();
	});

	it("should link both ways from a middle page", () => {
		render(<ExploreList items={[makeCard()]} page={2} totalPages={3} />);

		const nav = screen.getByRole("navigation", { name: "Paginação" });
		expect(within(nav).getByRole("link", { name: "Página 1" })).toHaveAttribute("href", "/explore");
		expect(within(nav).getByRole("link", { name: "Página 3" })).toHaveAttribute(
			"href",
			"/explore/page/3",
		);
		expect(screen.getByText("Página 2 de 3")).toBeInTheDocument();
	});

	it("should link back from the last page without a next link", () => {
		render(<ExploreList items={[makeCard()]} page={3} totalPages={3} />);

		const nav = screen.getByRole("navigation", { name: "Paginação" });
		expect(within(nav).getAllByRole("link")).toHaveLength(1);
		expect(within(nav).getByRole("link", { name: "Página 2" })).toHaveAttribute(
			"href",
			"/explore/page/2",
		);
		expect(screen.getByText("Página 3 de 3")).toBeInTheDocument();
	});
});
