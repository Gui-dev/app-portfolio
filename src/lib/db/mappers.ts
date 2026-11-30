import type { ProfileWithRelations } from "@/lib/db/schema";
import type { ProfileDraft } from "@/lib/validation/profile";

export function profileToDraft(profile: ProfileWithRelations): ProfileDraft {
	return {
		fullName: profile.fullName ?? "",
		headline: profile.headline ?? "",
		bio: profile.bio ?? "",
		location: profile.location ?? "",
		contactEmail: profile.contactEmail ?? "",
		githubUrl: profile.githubUrl ?? "",
		linkedinUrl: profile.linkedinUrl ?? "",
		monogramStyle: profile.monogramStyle,
		template: profile.template,
		colorMode: profile.colorMode,
		slug: profile.slug ?? "",
		experiences: profile.experiences.map((e) => ({
			kind: e.kind,
			role: e.role,
			company: e.company,
			period: e.period,
			description: e.description,
			sortOrder: e.sortOrder,
		})),
		projects: profile.projects.map((p) => ({
			name: p.name,
			description: p.description,
			repoUrl: p.repoUrl ?? "",
			demoUrl: p.demoUrl ?? "",
			tags: p.tags,
			sortOrder: p.sortOrder,
		})),
		skills: profile.skills.map((s) => s.name),
	};
}
