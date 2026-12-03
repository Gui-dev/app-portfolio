import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ContactRow, SocialLinks } from "./social-links";

describe("SocialLinks", () => {
	it("should render both profiles with safe external links", () => {
		render(
			<SocialLinks
				githubUrl="https://github.com/marina"
				linkedinUrl="https://linkedin.com/in/marina"
			/>,
		);

		const github = screen.getByRole("link", { name: "GitHub" });
		const linkedin = screen.getByRole("link", { name: "LinkedIn" });
		expect(github).toHaveAttribute("href", "https://github.com/marina");
		expect(linkedin).toHaveAttribute("href", "https://linkedin.com/in/marina");
		expect(github).toHaveAttribute("target", "_blank");
		expect(linkedin).toHaveAttribute("rel", "noopener noreferrer");
	});

	it("should render only the GitHub link when LinkedIn is missing", () => {
		render(<SocialLinks githubUrl="https://github.com/marina" linkedinUrl={null} />);

		expect(screen.getByRole("link", { name: "GitHub" })).toBeInTheDocument();
		expect(screen.queryByRole("link", { name: "LinkedIn" })).not.toBeInTheDocument();
	});

	it("should render only the LinkedIn link when GitHub is missing", () => {
		render(<SocialLinks githubUrl={null} linkedinUrl="https://linkedin.com/in/marina" />);

		expect(screen.getByRole("link", { name: "LinkedIn" })).toBeInTheDocument();
		expect(screen.queryByRole("link", { name: "GitHub" })).not.toBeInTheDocument();
	});

	it("should render nothing without social links", () => {
		const { container } = render(<SocialLinks githubUrl={null} linkedinUrl={null} />);

		expect(container).toBeEmptyDOMElement();
	});
});

describe("ContactRow", () => {
	it("should render the location and a mailto link", () => {
		render(<ContactRow location="São Paulo, SP" contactEmail="marina@example.com" />);

		expect(screen.getByText("São Paulo, SP")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "marina@example.com" })).toHaveAttribute(
			"href",
			"mailto:marina@example.com",
		);
	});

	it("should render only the location", () => {
		render(<ContactRow location="São Paulo, SP" contactEmail={null} />);

		expect(screen.getByText("São Paulo, SP")).toBeInTheDocument();
		expect(screen.queryByRole("link")).not.toBeInTheDocument();
	});

	it("should render only the email", () => {
		render(<ContactRow location={null} contactEmail="marina@example.com" />);

		expect(screen.getByRole("link", { name: "marina@example.com" })).toBeInTheDocument();
		expect(screen.queryByText("São Paulo, SP")).not.toBeInTheDocument();
	});

	it("should treat whitespace-only values as absent", () => {
		const { container } = render(<ContactRow location="   " contactEmail="   " />);

		expect(container).toBeEmptyDOMElement();
	});
});
