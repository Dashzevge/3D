import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import Skill from "../components/Skill";
import { GROUP_NAMES, SKILLS } from "../constants";

const Skills = () => {
  const [searchParams] = useSearchParams();
  const searchQuery = searchParams.get("search") ?? "";
  const [search, setSearch] = useState(searchQuery);
  const [group, setGroup] = useState("All");

  // A ?search= link (from a project's skill tag) fills the search box.
  const [lastQuery, setLastQuery] = useState(searchQuery);
  if (searchQuery !== lastQuery) {
    setLastQuery(searchQuery);
    if (searchQuery) {
      setSearch(searchQuery);
      setGroup("All");
    }
  }

  const filteredSkills = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return SKILLS.filter((skill) => {
      const matchesSearch = skill.label.toLowerCase().includes(normalizedSearch);
      const matchesGroup = group === "All" || skill.group === group;
      return matchesSearch && matchesGroup;
    }).sort((a, b) => b.years - a.years);
  }, [search, group]);

  const showClear = search.trim().length > 0 || group !== "All";

  return (
    <div className="border-b border-neutral-800 pb-24 px-4 max-w-5xl mx-auto">
      <p className="mt-3 text-center text-sm text-neutral-400">
        Below are the key technologies I’ve applied in designing, building, and operating scalable, production-grade applications throughout my career.
      </p>

      <div className="mt-10 mb-6 flex flex-col gap-4">
        <div className="w-full">
          <label className="sr-only" htmlFor="skills-search">
            Search skills
          </label>
          <input
            id="skills-search"
            type="text"
            placeholder="Search by name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-neutral-700 bg-neutral-950/80 p-3 text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
          />
        </div>
        <div className="no-scrollbar -mx-4 w-auto overflow-x-auto px-4 md:mx-0 md:overflow-visible md:px-0">
          <div className="flex gap-2 whitespace-nowrap md:flex-wrap">
            {GROUP_NAMES.map((g) => (
              <button
                key={g}
                onClick={() => setGroup(g)}
                className={[
                  "px-4 py-2 rounded-full text-sm font-medium transition-colors",
                  "border border-transparent focus-visible:outline-none",
                  "focus-visible:ring-2 focus-visible:ring-cyan-500/70",
                  group === g
                    ? "bg-cyan-500 text-neutral-900"
                    : "bg-neutral-900 text-white hover:bg-neutral-800 border-neutral-800",
                ].join(" ")}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
      </div>
      {filteredSkills.length > 0 ? (
        <motion.div
          key={`${group}-${search}`}
          initial="hidden"
          animate="visible"
          variants={{
            hidden: { opacity: 0 },
            visible: { opacity: 1, transition: { staggerChildren: 0.06 } },
          }}
          className="space-y-6"
        >
          {filteredSkills.map((skill, index) => (
            <motion.div
              key={`${skill.label}-${index}`}
              variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
            >
              <Skill {...skill} />
            </motion.div>
          ))}
        </motion.div>
      ) : (
        <div className="rounded-2xl border border-neutral-800 bg-neutral-950/70 p-8 text-center">
          <p className="text-neutral-400">No matching skills found.</p>
          {showClear && (
            <button
              onClick={() => {
                setSearch("");
                setGroup("All");
              }}
              className="mt-4 rounded-full border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm text-neutral-300 hover:border-cyan-400/40 hover:text-cyan-200 transition-colors"
            >
              Reset filters
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default Skills;
