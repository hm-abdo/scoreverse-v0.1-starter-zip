import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Hidden, Submit } from "@/components/form";
import { PageHeader, Panel } from "@/components/ui";
import { findModule } from "@/content";
import { PASS_MARK } from "@/lib/learning";
import { percent } from "@/lib/format";
import { submitQuiz } from "@/server/actions/learning";
import { requireUser } from "@/server/auth";
import { getLearning } from "@/server/data";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ retry?: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Quiz: ${findModule((await params).id)?.module.title ?? ""}` };
}

export default async function QuizPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const ref = findModule((await params).id);
  if (!ref) notFound();
  const { module, pillar } = ref;
  const learning = await getLearning(user.id);
  const last = learning.latest.get(module.id);
  const attempts = learning.attempts.filter((a) => a.moduleId === module.id).length;
  // "retry" holds the number of attempts when the learner chose to try again, so a new attempt shows its result.
  const showResult = last && (await searchParams).retry !== String(attempts);
  const passed = last ? last.score / last.total >= PASS_MARK : false;
  return (
    <>
      <p className="mb-3 text-sm text-soft"><Link className="link" href={`/learn/${pillar.id}`}>{pillar.name}</Link></p>
      <PageHeader title={`Quiz: ${module.title}`} intro={showResult ? `${passed ? "Passed" : "Not passed yet"}: ${last.score} of ${last.total} correct. Your best score is ${percent(learning.best.get(module.id) ?? 0)}.` : `${module.quiz.length} questions. You pass with ${percent(PASS_MARK)}.`}>
        {showResult && <Link className={`btn ${passed ? "" : "btn-main"}`} href={`/learn/quiz/${module.id}?retry=${attempts}`}>Try again</Link>}
        {showResult && passed && <Link className="btn btn-main" href={`/learn/${pillar.id}`}>Back to the curriculum</Link>}
      </PageHeader>
      {showResult ? (
        <ol className="max-w-3xl space-y-4">
          {module.quiz.map((question, i) => {
            const chosen = last.answers[i];
            const right = chosen === question.answer;
            return (
              <li key={question.prompt}>
                <Panel>
                  <p className="font-medium">{i + 1}. {question.prompt}</p>
                  <p className={`mt-3 text-sm ${right ? "text-good" : "text-bad"}`}>{right ? "Correct" : "Incorrect"}: {question.options[chosen ?? -1] ?? "no answer"}</p>
                  {!right && <p className="mt-1 text-sm">Right answer: {question.options[question.answer]}</p>}
                  <p className="mt-2 text-sm text-soft">{question.why}</p>
                </Panel>
              </li>
            );
          })}
        </ol>
      ) : (
        <ActionForm action={submitQuiz} className="max-w-3xl space-y-4">
          <Hidden values={{ moduleId: module.id }} />
          {module.quiz.map((question, i) => (
            <Panel key={question.prompt}>
              <fieldset>
                <legend className="font-medium">{i + 1}. {question.prompt}</legend>
                <div className="mt-3 space-y-1">
                  {question.options.map((option, o) => (
                    <label key={option} className="flex cursor-pointer items-start gap-3 rounded-[4px] px-2 py-2 text-sm hover:bg-raised">
                      <input type="radio" name={`q${i}`} value={o} required className="mt-0.5 size-4 accent-emerald" />{option}
                    </label>
                  ))}
                </div>
              </fieldset>
            </Panel>
          ))}
          <Submit>Check answers</Submit>
        </ActionForm>
      )}
    </>
  );
}
