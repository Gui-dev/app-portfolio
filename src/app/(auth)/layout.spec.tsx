import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AuthLayout from "./layout";

describe("AuthLayout", () => {
	it("should offer a link back to the home page", () => {
		render(
			<AuthLayout>
				<div>form</div>
			</AuthLayout>,
		);

		const homeLink = screen.getByRole("link", { name: /Voltar para o início/ });
		expect(homeLink).toHaveAttribute("href", "/");
	});

	it("should render the shared brand and its children", () => {
		render(
			<AuthLayout>
				<div>form</div>
			</AuthLayout>,
		);

		expect(screen.getByText("FolioCraft")).toBeInTheDocument();
		expect(screen.getByText("form")).toBeInTheDocument();
	});
});
