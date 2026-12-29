import React from 'react';
import remarkGfm from 'remark-gfm';

/** Adds tables, crossed-out text and plain web addresses to what an answer can show. */
export const answerPlugins = [remarkGfm];

// Opens beside the page, so text that is not saved yet is never left behind.
export const AnswerLink = ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

// A wide table scrolls inside its own box.
export const AnswerTable = ({ children }) => (
  <div className="answer-table" role="region" aria-label="Table" tabIndex={0}><table>{children}</table></div>
);
