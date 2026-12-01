import { describe, expect, it } from "vitest";
import type { Experience, ProfileWithRelations, Project, Skill } from "@/lib/db/schema";

import { profileToDraft } from "./mappers";

function makeProfile(overrides: Partial<ProfileWithRelations> = {}): ProfileWithRelations {
	return {
		id: "profile-id",
		userId: "user-id",
		slug: "bruce-wayne",
		fullName: "Bruce Wayne",
		headline: "CEO & Filantropo",
		bio: "Lidera a Wayne Enterprises e apoia causas sociais.",
		location: "Gotham City",
		contactEmail: "bruce@wayne.dev",
		githubUrl: "https://github.com/bruce-wayne",
		linkedinUrl: "https://www.linkedin.com/in/bruce-wayne",
		monogramStyle: "gradient",
		template: "modern",
		colorMode: "dark",
		revision: 0,
		isPublished: true,
		publishedAt: new Date("2026-01-01T00:00:00.000Z"),
		createdAt: new Date("2026-01-01T00:00:00.000Z"),
		updatedAt: new Date("2026-01-01T00:00:00.000Z"),
		experiences: [],
		projects: [],
		skills: [],
		...overrides,
	};
}

function makeExperience(overrides: Partial<Experience> = {}): Experience {
	return {
		id: "experience-id",
		profileId: "profile-id",
		kind: "formal",
		role: "CEO",
		company: "Wayne Enterprises",
		period: "2008 — atual",
		description: "Comanda a holding familiar.",
		sortOrder: 0,
		...overrides,
	};
}

function makeProject(overrides: Partial<Project> = {}): Project {
	return {
		id: "project-id",
		profileId: "profile-id",
		name: "Batcomputador",
		description: "Sistema de análise de evidências.",
		repoUrl: "https://github.com/bruce-wayne/batcomputador",
		demoUrl: "https://batcomputador.wayne.dev",
		tags: ["typescript", "postgres"],
		sortOrder: 0,
		...overrides,
	};
}

function makeSkill(overrides: Partial<Skill> = {}): Skill {
	return {
		id: "skill-id",
		profileId: "profile-id",
		name: "TypeScript",
		sortOrder: 0,
		...overrides,
	};
}

describe("profileToDraft", () => {
	it("should normalize nullable text fields to empty strings", () => {
		const draft = profileToDraft(
			makeProfile({
				fullName: null,
				headline: null,
				bio: null,
				location: null,
				contactEmail: null,
				githubUrl: null,
				linkedinUrl: null,
				slug: null,
			}),
		);

		expect(draft).toMatchObject({
			fullName: "",
			headline: "",
			bio: "",
			location: "",
			contactEmail: "",
			githubUrl: "",
			linkedinUrl: "",
			slug: "",
		});
	});

	it("should copy non-null scalar fields verbatim", () => {
		const draft = profileToDraft(
			makeProfile({
				fullName: "Selina Kyle",
				headline: "Consultora",
				bio: "Especialista em segurança.",
				location: "Gotham City",
				contactEmail: "selina@kyle.dev",
				githubUrl: "https://github.com/selina-kyle",
				linkedinUrl: "https://www.linkedin.com/in/selina-kyle",
				slug: "selina-kyle",
				monogramStyle: "outline",
				template: "minimal",
				colorMode: "light",
			}),
		);

		expect(draft).toMatchObject({
			fullName: "Selina Kyle",
			headline: "Consultora",
			bio: "Especialista em segurança.",
			location: "Gotham City",
			contactEmail: "selina@kyle.dev",
			githubUrl: "https://github.com/selina-kyle",
			linkedinUrl: "https://www.linkedin.com/in/selina-kyle",
			slug: "selina-kyle",
			monogramStyle: "outline",
			template: "minimal",
			colorMode: "light",
		});
	});

	it("should map experiences preserving fields and order", () => {
		const draft = profileToDraft(
			makeProfile({
				experiences: [
					makeExperience({ id: "exp-2", role: "CTO", sortOrder: 1 }),
					makeExperience({
						id: "exp-1",
						kind: "freelance",
						role: "Consultor",
						company: "Kyle Consulting",
						period: "2015 — 2019",
						description: "Projetos de segurança.",
						sortOrder: 0,
					}),
				],
			}),
		);

		expect(draft.experiences).toEqual([
			{
				kind: "formal",
				role: "CTO",
				company: "Wayne Enterprises",
				period: "2008 — atual",
				description: "Comanda a holding familiar.",
				sortOrder: 1,
			},
			{
				kind: "freelance",
				role: "Consultor",
				company: "Kyle Consulting",
				period: "2015 — 2019",
				description: "Projetos de segurança.",
				sortOrder: 0,
			},
		]);
	});

	it("should map projects preserving fields and order with url normalization", () => {
		const draft = profileToDraft(
			makeProfile({
				projects: [
					makeProject({ id: "project-1", name: "Oráculo", sortOrder: 1 }),
					makeProject({
						id: "project-2",
						name: "Batcomputador",
						description: "Sistema de análise.",
						repoUrl: null,
						demoUrl: null,
						tags: ["typescript"],
						sortOrder: 0,
					}),
				],
			}),
		);

		expect(draft.projects).toEqual([
			{
				name: "Oráculo",
				description: "Sistema de análise de evidências.",
				repoUrl: "https://github.com/bruce-wayne/batcomputador",
				demoUrl: "https://batcomputador.wayne.dev",
				tags: ["typescript", "postgres"],
				sortOrder: 1,
			},
			{
				name: "Batcomputador",
				description: "Sistema de análise.",
				repoUrl: "",
				demoUrl: "",
				tags: ["typescript"],
				sortOrder: 0,
			},
		]);
	});

	it("should map skills to their names preserving order", () => {
		const draft = profileToDraft(
			makeProfile({
				skills: [
					makeSkill({ id: "skill-2", name: "PostgreSQL", sortOrder: 1 }),
					makeSkill({ id: "skill-1", name: "TypeScript", sortOrder: 0 }),
				],
			}),
		);

		expect(draft.skills).toEqual(["PostgreSQL", "TypeScript"]);
	});

	it("should map empty relations to empty arrays", () => {
		const draft = profileToDraft(makeProfile());

		expect(draft.experiences).toEqual([]);
		expect(draft.projects).toEqual([]);
		expect(draft.skills).toEqual([]);
	});
});
