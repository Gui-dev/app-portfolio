"use client";

import * as TabsPrimitive from "@radix-ui/react-tabs";
import { type ReactElement, useCallback, useMemo, useRef, useState, useTransition } from "react";
import { publishProfile, saveProfileDraft, unpublishProfile } from "@/app/dashboard/actions";
import { profileToDraft } from "@/lib/db/mappers";
import type { ColorMode, ProfileWithRelations, Template } from "@/lib/db/schema";
import type { ProfileDraft } from "@/lib/validation/profile";
import { AppearanceTab } from "./appearance-tab";
import { EditorActionBar } from "./editor-action-bar";
import { EditorConflictDialog } from "./editor-conflict-dialog";
import { EditorHeader } from "./editor-header";
import { ExperienceTab } from "./experience-tab";
import { PreviewPanel } from "./preview-panel";
import { ProfileTab } from "./profile-tab";
import { ProjectsTab } from "./projects-tab";
import { SkillsTab } from "./skills-tab";
import { EDITOR_TABS, type EditorTabId, TabNav } from "./tab-nav";
import { TabPanel } from "./tab-panel";
import { useAutosave } from "./use-autosave";
import { usePreviewProfile } from "./use-preview-profile";

type MobileView = "edit" | "preview";

export function EditorShell({ profile }: { profile: ProfileWithRelations }): ReactElement {
	const [activeTab, setActiveTab] = useState<EditorTabId>("profile");
	const [mobileView, setMobileView] = useState<MobileView>("edit");
	const [formVersion, setFormVersion] = useState(0);
	const [initialDraft, setInitialDraft] = useState<ProfileDraft>(() => profileToDraft(profile));
	const [draft, setDraft] = useState<ProfileDraft>(() => profileToDraft(profile));
	const [serverFieldErrors, setServerFieldErrors] = useState<
		Partial<Record<keyof ProfileDraft, string>>
	>({});
	const [isPublished, setIsPublished] = useState(profile.isPublished);
	const [publishPending, startPublish] = useTransition();
	const [conflict, setConflict] = useState<ProfileWithRelations | null>(null);
	const revisionRef = useRef(profile.revision);

	const save = useCallback(async (values: ProfileDraft) => {
		const result = await saveProfileDraft(values, revisionRef.current);
		if (!result.ok) {
			if (result.fieldErrors) {
				setServerFieldErrors(result.fieldErrors as Partial<Record<keyof ProfileDraft, string>>);
			}
			if (result.conflict) {
				setConflict(result.conflict.profile);
			}
			throw new Error(result.error ?? "Save failed");
		}
		revisionRef.current = result.profile.revision;
		setServerFieldErrors({});
		setIsPublished(result.profile.isPublished);
	}, []);

	const { status, isDirty, saveNow, resetBaseline } = useAutosave({
		values: draft,
		save,
		delay: 800,
	});

	const publicSlug = draft.slug?.trim() || profile.slug || "seu-slug";
	const pdfHref =
		isPublished && !isDirty && status !== "saving" && status !== "error" && draft.slug.trim()
			? `/api/pdf/${draft.slug.trim()}`
			: undefined;
	const previewProfile = usePreviewProfile(profile, draft);

	const onPublish = () => {
		startPublish(async () => {
			const saveResult = await saveProfileDraft(draft, revisionRef.current);
			if (!saveResult.ok) {
				if (saveResult.fieldErrors) {
					setServerFieldErrors(
						saveResult.fieldErrors as Partial<Record<keyof ProfileDraft, string>>,
					);
				}
				if (saveResult.conflict) {
					setConflict(saveResult.conflict.profile);
				}
				return;
			}
			revisionRef.current = saveResult.profile.revision;
			setServerFieldErrors({});
			setIsPublished(saveResult.profile.isPublished);

			const result = saveResult.profile.isPublished
				? await unpublishProfile()
				: await publishProfile();
			if (!result.ok) {
				if (result.fieldErrors) {
					setServerFieldErrors(result.fieldErrors as Partial<Record<keyof ProfileDraft, string>>);
				}
				return;
			}

			const nextDraft = profileToDraft(result.profile);
			revisionRef.current = result.profile.revision;
			setServerFieldErrors({});
			setIsPublished(result.profile.isPublished);
			setInitialDraft(nextDraft);
			setDraft(nextDraft);
			resetBaseline(nextDraft);
			setFormVersion((v) => v + 1);
		});
	};

	const handleReload = useCallback(() => {
		if (!conflict) return;
		const serverDraft = profileToDraft(conflict);
		revisionRef.current = conflict.revision;
		setServerFieldErrors({});
		setIsPublished(conflict.isPublished);
		setInitialDraft(serverDraft);
		setDraft(serverDraft);
		resetBaseline(serverDraft);
		setFormVersion((v) => v + 1);
		setConflict(null);
	}, [conflict, resetBaseline]);

	const handleOverwrite = useCallback(() => {
		if (!conflict) return;
		revisionRef.current = conflict.revision;
		setConflict(null);
		void saveNow();
	}, [conflict, saveNow]);

	const onProfileValuesChange = useCallback((values: ProfileDraft) => {
		setDraft((current) => ({
			...current,
			bio: values.bio,
			contactEmail: values.contactEmail,
			fullName: values.fullName,
			githubUrl: values.githubUrl,
			headline: values.headline,
			linkedinUrl: values.linkedinUrl,
			location: values.location,
			monogramStyle: values.monogramStyle,
			slug: values.slug,
		}));
	}, []);
	const onExperiencesChange = useCallback((experiences: ProfileDraft["experiences"]) => {
		setDraft((current) =>
			JSON.stringify(current.experiences) === JSON.stringify(experiences)
				? current
				: { ...current, experiences },
		);
	}, []);
	const onProjectsChange = useCallback((projects: ProfileDraft["projects"]) => {
		setDraft((current) =>
			JSON.stringify(current.projects) === JSON.stringify(projects)
				? current
				: { ...current, projects },
		);
	}, []);
	const onSkillsChange = useCallback((skills: ProfileDraft["skills"]) => {
		setDraft((current) =>
			JSON.stringify(current.skills) === JSON.stringify(skills) ? current : { ...current, skills },
		);
	}, []);
	const onTemplateChange = useCallback((template: Template) => {
		setDraft((current) => (current.template === template ? current : { ...current, template }));
	}, []);
	const onColorModeChange = useCallback((colorMode: ColorMode) => {
		setDraft((current) => (current.colorMode === colorMode ? current : { ...current, colorMode }));
	}, []);

	const profileTab = useMemo(
		() => (
			<ProfileTab
				defaultValues={initialDraft}
				key={`profile-${formVersion}`}
				onValuesChange={onProfileValuesChange}
				serverFieldErrors={serverFieldErrors}
			/>
		),
		[formVersion, initialDraft, onProfileValuesChange, serverFieldErrors],
	);

	return (
		<div className="flex h-full min-h-0 flex-col bg-bg" data-mobile-view={mobileView}>
			<div className="flex shrink-0 items-center justify-center gap-2 border-b border-border bg-surface-2 px-4 py-2 lg:hidden">
				<button
					aria-pressed={mobileView === "edit"}
					className={`rounded-lg px-4 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
						mobileView === "edit" ? "bg-accent-strong text-fg" : "text-muted"
					}`}
					onClick={() => setMobileView("edit")}
					type="button"
				>
					Editar
				</button>
				<button
					aria-pressed={mobileView === "preview"}
					className={`rounded-lg px-4 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
						mobileView === "preview" ? "bg-accent-strong text-fg" : "text-muted"
					}`}
					onClick={() => setMobileView("preview")}
					type="button"
				>
					Prévia
				</button>
			</div>

			<div className="flex min-h-0 flex-1 flex-col lg:flex-row">
				<main
					aria-label="Área do editor"
					className={`min-h-0 w-full border-r border-border lg:flex lg:w-[55%] lg:flex-col ${
						mobileView === "edit" ? "flex flex-col" : "hidden"
					}`}
				>
					<EditorHeader publicSlug={publicSlug} />
					<TabsPrimitive.Root
						className="flex min-h-0 w-full flex-1 flex-col"
						onValueChange={(next) => setActiveTab(next as EditorTabId)}
						value={activeTab}
					>
						<TabNav />
						{EDITOR_TABS.map((tab) => (
							<TabPanel key={tab.id} value={tab.id}>
								{tab.id === "profile" ? (
									profileTab
								) : tab.id === "experience" ? (
									<ExperienceTab
										defaultValues={initialDraft.experiences}
										key={`experience-${formVersion}`}
										onValuesChange={onExperiencesChange}
										serverFieldErrors={serverFieldErrors}
									/>
								) : tab.id === "projects" ? (
									<ProjectsTab
										defaultValues={initialDraft.projects}
										key={`projects-${formVersion}`}
										onValuesChange={onProjectsChange}
										serverFieldErrors={serverFieldErrors}
									/>
								) : tab.id === "skills" ? (
									<SkillsTab
										defaultValues={initialDraft.skills}
										key={`skills-${formVersion}`}
										onValuesChange={onSkillsChange}
									/>
								) : (
									<AppearanceTab
										colorMode={draft.colorMode}
										onColorModeChange={onColorModeChange}
										onTemplateChange={onTemplateChange}
										template={draft.template}
									/>
								)}
							</TabPanel>
						))}
					</TabsPrimitive.Root>
					<EditorActionBar
						isDirty={isDirty}
						isPublished={isPublished}
						onPublish={onPublish}
						pdfHref={pdfHref}
						publishPending={publishPending}
						status={status}
					/>
				</main>
				<div className={`min-h-0 flex-1 ${mobileView === "preview" ? "block" : "hidden"} lg:block`}>
					<PreviewPanel
						onColorModeChange={onColorModeChange}
						profile={previewProfile}
						publicSlug={publicSlug}
					/>
				</div>
			</div>
			<EditorConflictDialog
				onOverwrite={handleOverwrite}
				onReload={handleReload}
				open={conflict !== null}
			/>
		</div>
	);
}
