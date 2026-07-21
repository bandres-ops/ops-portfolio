import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';

export default function RichTextLabel({ value, onChange, type = 'paragraph', placeholder = '' }) {
  const textValue = (value && value.text) ? value.text : '';

  const handleChange = (content) => {
    onChange({ text: content });
  };

  const modules = {
    toolbar: [
      [{ 'header': [1, 2, 3, false] }],
      ['bold', 'italic', 'underline', 'strike'],
      [{ 'color': [] }, { 'background': [] }],
      [{ 'align': [] }],
      [{ 'list': 'ordered'}, { 'list': 'bullet' }],
      ['link'],
      ['clean']
    ]
  };

  return (
    <div className="bg-surface-white border border-border-default rounded-xl overflow-hidden [&_.ql-toolbar]:border-none [&_.ql-toolbar]:border-b [&_.ql-toolbar]:border-border-default [&_.ql-container]:border-none [&_.ql-editor]:min-h-[150px] [&_.ql-editor]:text-text-primary [&_.ql-editor]:text-base">
      <ReactQuill 
        theme="snow"
        value={textValue}
        onChange={handleChange}
        modules={modules}
        placeholder={placeholder || 'Escribe aquí...'}
      />
    </div>
  );
}
