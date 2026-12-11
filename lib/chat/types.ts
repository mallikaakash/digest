export type ChatCitation = {
  paperId: string;
  chunkId: string;
  quote: string;
  page: number | null;
  section: string | null;
};

export type ChatAssistantMessage = {
  content: string;
  citations: ChatCitation[];
};