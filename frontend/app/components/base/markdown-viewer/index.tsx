import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import "./styles.css";

function MarkdownViewer({ content }: { content: string }) {
  return (
    <div className="max-w-none">
      <ReactMarkdown
        rehypePlugins={[rehypeHighlight]}
        components={{
          // Style headers
          h1: ({ children }) => (
            <h1 className="text-lg font-bold text-gray-900 mt-4 mb-2 first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-base font-bold text-gray-900 mt-3 mb-2 first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-sm font-bold text-gray-900 mt-2 mb-1 first:mt-0">
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="text-sm font-semibold text-gray-800 mt-2 mb-1 first:mt-0">
              {children}
            </h4>
          ),
          // Style code blocks
          pre: ({ children }) => (
            <pre className="text-gray-100 rounded-lg overflow-x-auto text-xs my-2 font-mono">
              {children}
            </pre>
          ),
          code: ({ children, ...props }) => {
            const className = props.className || "";
            return (
              <code
                className={`bg-gray-300 text-gray-800 px-1 py-0.5 rounded text-xs font-mono ${className}`}
              >
                {children}
              </code>
            );
          },
          // Style lists
          ul: ({ children }) => (
            <ul className="list-disc list-inside my-2 space-y-1">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal list-inside my-2 space-y-1">
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <li className="text-sm text-gray-700">{children}</li>
          ),
          // Style paragraphs
          p: ({ children }) => (
            <p className="my-2 text-gray-700 leading-relaxed first:mt-0 last:mb-0">
              {children}
            </p>
          ),
          // Style strong/bold text
          strong: ({ children }) => (
            <strong className="font-semibold text-gray-900">{children}</strong>
          ),
          // Style horizontal rules
          hr: () => <hr className="my-4 border-gray-300" />,
          // Style blockquotes
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-gray-300 pl-3 my-2 italic text-gray-600">
              {children}
            </blockquote>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

export default MarkdownViewer;
