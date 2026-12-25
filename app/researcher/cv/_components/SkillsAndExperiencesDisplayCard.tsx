"use client";

import { confirmDialog, notify } from "@/components/ui/feedback";
import { useEffect, useState, useTransition } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Code, Briefcase, Calendar, Pencil, Trash2 } from "lucide-react";
import { SkillDialog } from "./SkillDialog";
import { ExperienceDialog } from "./ExperienceDialog";
import { deleteSkill, deleteExperience } from "../_actions";
import type { Skill, Experience } from "@prisma/client";

interface SkillsAndExperiencesDisplayCardProps {
  skills: Skill[];
  experiences: Experience[];
  onSkillsChange?: (skills: Skill[]) => void;
  onExperiencesChange?: (experiences: Experience[]) => void;
}

const skillLevelLabels: Record<string, string> = {
  LEVEL_1: "مبتدئ",
  LEVEL_2: "متوسط",
  LEVEL_3: "جيد",
  LEVEL_4: "متقدم",
  LEVEL_5: "خبير",
};

const skillLevelColors: Record<string, string> = {
  LEVEL_1: "bg-blue-100 text-blue-700 border-blue-200",
  LEVEL_2: "bg-orange-100 text-orange-700 border-orange-200",
  LEVEL_3: "bg-orange-100 text-orange-700 border-orange-200",
  LEVEL_4: "bg-green-100 text-green-700 border-green-200",
  LEVEL_5: "bg-green-100 text-green-700 border-green-200",
};

export function SkillsAndExperiencesDisplayCard({
  skills,
  experiences,
  onSkillsChange,
  onExperiencesChange,
}: SkillsAndExperiencesDisplayCardProps) {
  const [localSkills, setLocalSkills] = useState(skills);
  const [localExperiences, setLocalExperiences] = useState(experiences);
  const [isSkillDialogOpen, setIsSkillDialogOpen] = useState(false);
  const [isExperienceDialogOpen, setIsExperienceDialogOpen] = useState(false);
  const [editingSkill, setEditingSkill] = useState<Skill | null>(null);
  const [editingExperience, setEditingExperience] = useState<Experience | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setLocalSkills(skills);
  }, [skills]);

  useEffect(() => {
    setLocalExperiences(experiences);
  }, [experiences]);

  const formatDate = (date: Date | string): string => {
    return new Date(date).toLocaleDateString("ar-IQ-u-nu-latn", {
      year: "numeric",
      month: "short",
    });
  };

  const handleOpenSkillDialog = (skill: Skill) => {
    setEditingSkill(skill);
    setIsSkillDialogOpen(true);
  };

  const handleCloseSkillDialog = () => {
    setIsSkillDialogOpen(false);
    setEditingSkill(null);
  };

  const handleOpenExperienceDialog = (experience: Experience) => {
    setEditingExperience(experience);
    setIsExperienceDialogOpen(true);
  };

  const handleCloseExperienceDialog = () => {
    setIsExperienceDialogOpen(false);
    setEditingExperience(null);
  };

  const handleDeleteSkill = async (skill: Skill) => {
    if (!(await confirmDialog(`حذف المهارة «${skill.name}»؟`))) return;

    startTransition(async () => {
      const result = await deleteSkill(skill.id);
      if (result.success) {
        setLocalSkills((prev) => {
          const next = prev.filter((item) => item.id !== skill.id);
          onSkillsChange?.(next);
          return next;
        });
      } else {
        notify(result.error || "حدث خطأ أثناء حذف المهارة");
      }
    });
  };

  const handleDeleteExperience = async (experience: Experience) => {
    if (!(await confirmDialog(`حذف الخبرة «${experience.title}»؟`))) return;

    startTransition(async () => {
      const result = await deleteExperience(experience.id);
      if (result.success) {
        setLocalExperiences((prev) => {
          const next = prev.filter((item) => item.id !== experience.id);
          onExperiencesChange?.(next);
          return next;
        });
      } else {
        notify(result.error || "حدث خطأ أثناء حذف الخبرة");
      }
    });
  };

  return (
    <>
      <Card className="rounded-xl md:rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-2 gap-0 overflow-hidden">
        <CardHeader className="p-3 md:p-6 pb-2.5 md:pb-4">
          <CardTitle className="text-sm md:text-base font-semibold text-slate-900 flex items-center gap-2">
            <Code className="h-4 w-4 md:h-5 md:w-5 text-blue-600 shrink-0" />
            المهارات والخبرات
          </CardTitle>
        </CardHeader>
        <CardContent className="p-3 md:p-6 pt-0 space-y-4 md:space-y-6">
          {/* Skills */}
          <div>
            <h3 className="text-xs md:text-sm font-medium text-slate-700 mb-2 md:mb-3">المهارات</h3>
            {localSkills.length > 0 ? (
              <div className="space-y-2">
                {localSkills.map((skill) => (
                  <div
                    key={skill.id}
                    className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                  >
                    <div className="flex items-center gap-2 px-2.5 md:px-3 py-2 md:py-2.5">
                      <span className="font-medium text-slate-900 text-[12px] md:text-sm truncate flex-1 min-w-0">
                        {skill.name}
                      </span>
                      <Badge
                        variant="outline"
                        className={`text-xs md:text-xs shrink-0 ${
                          skillLevelColors[skill.level] ||
                          "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {skillLevelLabels[skill.level] || skill.level}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-end gap-1 border-t border-slate-100 px-2 py-1.5 md:px-3 bg-slate-50/50">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleOpenSkillDialog(skill)}
                        className="h-7 px-2 text-xs gap-1 text-slate-600 hover:text-blue-700"
                        aria-label={`تعديل ${skill.name}`}
                      >
                        <Pencil className="h-3 w-3 md:h-3.5 md:w-3.5" />
                        تعديل
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleDeleteSkill(skill)}
                        className="h-7 px-2 text-xs gap-1 text-slate-600 hover:text-rose-700"
                        aria-label={`حذف ${skill.name}`}
                      >
                        <Trash2 className="h-3 w-3 md:h-3.5 md:w-3.5" />
                        حذف
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 text-center py-2">لا توجد مهارات مضافة</p>
            )}
          </div>

          {/* Experiences */}
          <div>
            <h3 className="text-xs md:text-sm font-medium text-slate-700 flex items-center gap-2 mb-2 md:mb-3">
              <Briefcase className="h-3.5 w-3.5 md:h-4 md:w-4" />
              الخبرات
            </h3>
            {localExperiences.length > 0 ? (
              <div className="space-y-2 md:space-y-3">
                {localExperiences.map((experience) => {
                  const orgLower = experience.organization?.toLowerCase() || "";
                  const titleLower = experience.title?.toLowerCase() || "";
                  const isAcademic =
                    orgLower.includes("جامعة") ||
                    orgLower.includes("كلية") ||
                    orgLower.includes("معهد") ||
                    titleLower.includes("أستاذ") ||
                    titleLower.includes("باحث") ||
                    titleLower.includes("مدرس");

                  const experienceType = isAcademic ? "خبرة أكاديمية" : "خبرة مهنية";
                  const experienceTypeColor = isAcademic
                    ? "bg-green-100 text-green-700 border-green-200"
                    : "bg-blue-100 text-blue-700 border-blue-200";

                  return (
                    <div
                      key={experience.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 overflow-hidden"
                    >
                      <div className="p-2.5 md:p-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 md:gap-2 mb-1 flex-wrap">
                            <h4 className="text-xs md:text-sm font-semibold text-slate-900">
                              {experience.title}
                            </h4>
                            <Badge
                              variant="outline"
                              className={`text-xs md:text-xs ${experienceTypeColor}`}
                            >
                              {experienceType}
                            </Badge>
                          </div>
                          <p className="text-xs text-slate-600 mb-1.5 md:mb-2">
                            {experience.organization}
                          </p>
                          <div className="flex items-center gap-1.5 md:gap-2 text-xs text-slate-500">
                            <Calendar className="h-3 w-3 md:h-3.5 md:w-3.5 shrink-0" />
                            <span>
                              {formatDate(experience.startDate)} -{" "}
                              {experience.endDate
                                ? formatDate(experience.endDate)
                                : "حتى الآن"}
                            </span>
                          </div>
                          {experience.description && (
                            <p className="text-xs text-slate-600 mt-1.5 md:mt-2 leading-relaxed">
                              {experience.description}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-1 border-t border-slate-100 px-2 py-1.5 md:px-3 bg-white/70">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isPending}
                          onClick={() => handleOpenExperienceDialog(experience)}
                          className="h-7 px-2 text-xs gap-1 text-slate-600 hover:text-blue-700"
                          aria-label={`تعديل ${experience.title}`}
                        >
                          <Pencil className="h-3 w-3 md:h-3.5 md:w-3.5" />
                          تعديل
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isPending}
                          onClick={() => handleDeleteExperience(experience)}
                          className="h-7 px-2 text-xs gap-1 text-slate-600 hover:text-rose-700"
                          aria-label={`حذف ${experience.title}`}
                        >
                          <Trash2 className="h-3 w-3 md:h-3.5 md:w-3.5" />
                          حذف
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-slate-500 text-center py-2">لا توجد خبرات مضافة</p>
            )}
          </div>
        </CardContent>
      </Card>

      <SkillDialog
        key={editingSkill?.id || "skill-closed"}
        isOpen={isSkillDialogOpen}
        onCloseAction={handleCloseSkillDialog}
        editingSkill={editingSkill}
        isPending={isPending}
        onSuccess={(skill, mode) => {
          setLocalSkills((prev) => {
            const next =
              mode === "update"
                ? prev.map((item) => (item.id === skill.id ? skill : item))
                : [skill, ...prev];
            onSkillsChange?.(next);
            return next;
          });
        }}
      />

      <ExperienceDialog
        key={editingExperience?.id || "experience-closed"}
        isOpen={isExperienceDialogOpen}
        onCloseAction={handleCloseExperienceDialog}
        editingExperience={editingExperience}
        isPending={isPending}
        onSuccess={(experience, mode) => {
          setLocalExperiences((prev) => {
            const next =
              mode === "update"
                ? prev.map((item) => (item.id === experience.id ? experience : item))
                : [experience, ...prev];
            onExperiencesChange?.(next);
            return next;
          });
        }}
      />
    </>
  );
}
