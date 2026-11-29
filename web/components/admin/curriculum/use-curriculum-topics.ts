import { useCallback } from "react";
import type {
  CurriculumChapter,
  CurriculumSubject,
  CurriculumTopic,
  TopicFormData,
} from "./curriculum-types";
import { reorderItemsWithPosition } from "./curriculum-mutations";

export function useCurriculumTopics(
  selectedSubject: CurriculumSubject | null,
  setChaptersBySubject: React.Dispatch<
    React.SetStateAction<Record<string, CurriculumChapter[]>>
  >,
) {
  const addTopic = useCallback(
    (chapterId: string, data: TopicFormData) => {
      if (!selectedSubject) return;
      const subjectId = selectedSubject.id;
      setChaptersBySubject((prev) => ({
        ...prev,
        [subjectId]: (prev[subjectId] || []).map((ch) => {
          if (ch.id !== chapterId) return ch;
          const newTopic: CurriculumTopic = {
            id: `topic-${Date.now().toString(36)}`,
            title: data.title.trim(),
            position: data.position || ch.topics.length + 1,
            isCovered: data.isCovered ?? true,
          };
          return { ...ch, topics: [...ch.topics, newTopic] };
        }),
      }));
    },
    [selectedSubject, setChaptersBySubject],
  );

  const editTopic = useCallback(
    (chapterId: string, topicId: string, data: Partial<TopicFormData>) => {
      if (!selectedSubject) return;
      const subjectId = selectedSubject.id;
      setChaptersBySubject((prev) => ({
        ...prev,
        [subjectId]: (prev[subjectId] || []).map((ch) =>
          ch.id !== chapterId
            ? ch
            : {
                ...ch,
                topics: ch.topics.map((t) =>
                  t.id !== topicId
                    ? t
                    : {
                        ...t,
                        title:
                          data.title !== undefined
                            ? data.title.trim()
                            : t.title,
                        position:
                          data.position !== undefined
                            ? data.position
                            : t.position,
                        isCovered:
                          data.isCovered !== undefined
                            ? data.isCovered
                            : t.isCovered,
                      },
                ),
              },
        ),
      }));
    },
    [selectedSubject, setChaptersBySubject],
  );

  const deleteTopic = useCallback(
    (chapterId: string, topicId: string) => {
      if (!selectedSubject) return;
      const subjectId = selectedSubject.id;
      setChaptersBySubject((prev) => ({
        ...prev,
        [subjectId]: (prev[subjectId] || []).map((ch) =>
          ch.id !== chapterId
            ? ch
            : {
                ...ch,
                topics: ch.topics
                  .filter((t) => t.id !== topicId)
                  .map((t, idx) => ({ ...t, position: idx + 1 })),
              },
        ),
      }));
    },
    [selectedSubject, setChaptersBySubject],
  );

  const reorderTopic = useCallback(
    (chapterId: string, topicId: string, direction: "up" | "down") => {
      if (!selectedSubject) return;
      const subjectId = selectedSubject.id;
      setChaptersBySubject((prev) => ({
        ...prev,
        [subjectId]: (prev[subjectId] || []).map((ch) =>
          ch.id !== chapterId
            ? ch
            : {
                ...ch,
                topics: reorderItemsWithPosition(ch.topics, topicId, direction),
              },
        ),
      }));
    },
    [selectedSubject, setChaptersBySubject],
  );

  return { addTopic, editTopic, deleteTopic, reorderTopic };
}
