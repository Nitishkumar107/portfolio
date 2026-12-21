"use client";

import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { motion } from "motion/react";

import type { Skill } from "./SkillSection";

interface SkillChartsProps {
  skills: Skill[];
}

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function SkillCharts({ skills }: SkillChartsProps) {
  // Group skills by category
  const skillsByCategory = skills.reduce(
    (acc: Record<string, Skill[]>, skill: Skill) => {
      const category = skill.category || "Other";
      if (!acc[category]) {
        acc[category] = [];
      }
      acc[category].push(skill);
      return acc;
    },
    {} as Record<string, Skill[]>,
  );

  const categories = Object.keys(skillsByCategory);
  const defaultCategory = categories[0] || "";

  return (
    <section id="skills" className="py-20 bg-muted/30 overflow-hidden">
      <div className="container mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-12"
        >
          <h2 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600">
            Skills & Expertise
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Depth is computed from real evidence: years used in my roles and
            the projects that use each skill.
          </p>
        </motion.div>

        <div className="max-w-5xl mx-auto">
          <Tabs defaultValue={defaultCategory} className="w-full">
            <div className="flex justify-center mb-12 overflow-x-auto pb-4">
              <TabsList className="h-auto flex-wrap justify-center gap-2 bg-transparent p-0">
                {categories.map((category) => (
                  <TabsTrigger
                    key={category}
                    value={category}
                    className="px-6 py-3 rounded-full text-base border border-muted bg-background/50 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary transition-all duration-300 shadow-sm hover:border-primary/50"
                  >
                    {category}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            {Object.entries(skillsByCategory).map(
              ([category, categorySkills]) => (
                <TabsContent
                  key={category}
                  value={category}
                  className="mt-0 focus-visible:ring-0"
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.4 }}
                    className="bg-background/50 backdrop-blur-md rounded-[3rem] p-8 md:p-12 border border-primary/10 shadow-2xl relative overflow-hidden"
                  >
                    <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-purple-500/5 pointer-events-none" />

                    <div className="h-[500px] md:h-[600px] w-full relative z-10">
                      <ResponsiveContainer width="100%" height="100%">
                        <RadarChart
                          cx="50%"
                          cy="50%"
                          outerRadius="70%"
                          data={categorySkills}
                        >
                          <PolarGrid
                            gridType="polygon"
                            stroke="currentColor"
                            className="text-muted-foreground/30"
                          />
                          <PolarAngleAxis
                            dataKey="name"
                            tick={{
                              fill: "currentColor",
                              fontSize: 14,
                              fontWeight: 600,
                            }}
                            className="text-foreground"
                          />
                          <PolarRadiusAxis
                            angle={30}
                            domain={[0, 100]}
                            tick={false}
                            axisLine={false}
                          />
                          <Radar
                            name={category}
                            dataKey="score"
                            stroke="var(--primary)"
                            strokeWidth={4}
                            fill="var(--primary)"
                            fillOpacity={0.4}
                            dot={{
                              r: 6,
                              fill: "var(--primary)",
                              strokeWidth: 3,
                              stroke: "var(--background)",
                            }}
                            activeDot={{ r: 8, strokeWidth: 0 }}
                          />
                          <Tooltip
                            cursor={false}
                            content={({ active, payload }) => {
                              if (active && payload && payload.length) {
                                const data = payload[0].payload;
                                return (
                                  <div className="bg-background/95 backdrop-blur-xl border border-primary/20 p-5 rounded-2xl shadow-2xl min-w-[200px]">
                                    <p className="font-bold text-primary text-xl mb-2">
                                      {data.name}
                                    </p>
                                    <div className="flex items-center gap-3 mb-2">
                                      <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden">
                                        <div
                                          className="h-full bg-primary transition-all duration-500"
                                          style={{
                                            width: `${data.score}%`,
                                          }}
                                        />
                                      </div>
                                      <span className="text-sm font-bold">
                                        {data.score}
                                      </span>
                                    </div>
                                    <p className="text-sm text-muted-foreground">
                                      {data.source === "evidence"
                                        ? [
                                            data.years > 0 &&
                                              `${data.years} yrs in roles`,
                                            data.projects > 0 &&
                                              `${data.projects} project${data.projects > 1 ? "s" : ""}`,
                                          ]
                                            .filter(Boolean)
                                            .join(" · ")
                                        : "Self-rated"}
                                    </p>
                                  </div>
                                );
                              }
                              return null;
                            }}
                          />
                        </RadarChart>
                      </ResponsiveContainer>
                    </div>
                  </motion.div>
                </TabsContent>
              ),
            )}
          </Tabs>
        </div>
      </div>
    </section>
  );
}
