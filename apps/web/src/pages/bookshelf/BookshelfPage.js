import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { App, Button, Card, Col, Empty, Form, Input, InputNumber, Modal, Row, Space, Spin, Typography } from 'antd';
import { createBook, listBooks } from '../../api/books';
const { Title, Paragraph, Text } = Typography;
export const BookshelfPage = () => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { message } = App.useApp();
    const [open, setOpen] = useState(false);
    const [form] = Form.useForm();
    const booksQuery = useQuery({ queryKey: ['books'], queryFn: listBooks });
    const createMutation = useMutation({
        mutationFn: createBook,
        onSuccess: (book) => {
            void queryClient.invalidateQueries({ queryKey: ['books'] });
            setOpen(false);
            form.resetFields();
            message.success('书籍已创建，正在进入工作台');
            navigate(`/books/${book.id}/workbench`);
        }
    });
    const content = useMemo(() => {
        if (booksQuery.isLoading) {
            return _jsx(Spin, { size: 'large' });
        }
        if (!booksQuery.data?.length) {
            return _jsx(Empty, { description: '\u8FD8\u6CA1\u6709\u4E66\u7C4D\uFF0C\u5148\u521B\u5EFA\u7B2C\u4E00\u672C\u5C0F\u8BF4\u9879\u76EE\u3002' });
        }
        return (_jsx(Row, { gutter: [16, 16], children: booksQuery.data.map((book) => (_jsx(Col, { xs: 24, md: 12, xl: 8, children: _jsx(Card, { hoverable: true, style: { height: '100%' }, onClick: () => navigate(`/books/${book.id}/dashboard`), children: _jsxs(Space, { direction: 'vertical', size: 8, style: { width: '100%' }, children: [_jsx(Title, { level: 4, style: { margin: 0 }, children: book.title }), _jsx(Text, { type: 'secondary', children: book.genre }), _jsx(Paragraph, { ellipsis: { rows: 3 }, style: { minHeight: 66 }, children: book.description }), _jsxs(Text, { children: ["\u7AE0\u8282: ", book.totalChapters, " / ", book.plannedChapters] }), _jsxs(Text, { children: ["\u603B\u5B57\u6570: ", book.totalWords] }), _jsxs(Text, { type: 'secondary', children: ["\u6700\u8FD1\u66F4\u65B0: ", new Date(book.updatedAt).toLocaleString()] })] }) }) }, book.id))) }));
    }, [booksQuery.data, booksQuery.isLoading, navigate]);
    return (_jsxs(_Fragment, { children: [_jsx("div", { style: { minHeight: '100vh', background: '#111827', color: '#fff', padding: 24 }, children: _jsxs(Space, { direction: 'vertical', size: 24, style: { width: '100%' }, children: [_jsxs(Space, { style: { width: '100%', justifyContent: 'space-between' }, children: [_jsxs("div", { children: [_jsx(Title, { level: 2, style: { color: '#fff', margin: 0 }, children: "\u5C0F\u8BF4\u4E66\u67B6" }), _jsx(Text, { type: 'secondary', children: "\u672C\u5730\u8FD0\u884C\u3001\u957F\u671F\u521B\u4F5C\u3001\u56F4\u7ED5\u4E00\u672C\u5C0F\u8BF4\u7BA1\u7406\u5B8C\u6574\u8D44\u6599\u4E0E AI \u5DE5\u4F5C\u6D41\u3002" })] }), _jsx(Button, { type: 'primary', size: 'large', onClick: () => setOpen(true), children: "\u65B0\u5EFA\u4E66\u7C4D" })] }), content] }) }), _jsx(Modal, { title: '\u65B0\u5EFA\u4E66\u7C4D', open: open, onCancel: () => setOpen(false), onOk: () => form.submit(), confirmLoading: createMutation.isPending, destroyOnHidden: true, children: _jsxs(Form, { form: form, layout: 'vertical', onFinish: (values) => createMutation.mutate(values), children: [_jsx(Form.Item, { name: 'title', label: '\u4E66\u540D', rules: [{ required: true, message: '请输入书名' }], children: _jsx(Input, { placeholder: '\u4F8B\u5982\uFF1A\u4E07\u754C\u5F52\u9014' }) }), _jsx(Form.Item, { name: 'genre', label: '\u7C7B\u578B', rules: [{ required: true, message: '请输入类型' }], children: _jsx(Input, { placeholder: '\u4F8B\u5982\uFF1A\u7384\u5E7B\u3001\u90FD\u5E02\u3001\u60AC\u7591' }) }), _jsx(Form.Item, { name: 'plannedChapters', label: '\u9884\u8BA1\u7AE0\u8282\u6570', rules: [{ required: true, message: '请输入预计章节数' }], children: _jsx(InputNumber, { min: 1, style: { width: '100%' } }) }), _jsx(Form.Item, { name: 'targetWordsPerChapter', label: '\u6BCF\u7AE0\u9884\u8BA1\u5B57\u6570', rules: [{ required: true, message: '请输入每章预计字数' }], children: _jsx(InputNumber, { min: 100, style: { width: '100%' } }) }), _jsx(Form.Item, { name: 'description', label: '\u5C0F\u8BF4\u7B80\u4ECB', rules: [{ required: true, message: '请输入简介' }], children: _jsx(Input.TextArea, { rows: 5, placeholder: '\u6982\u8FF0\u6545\u4E8B\u6838\u5FC3\u8BBE\u5B9A\u3001\u4E3B\u9898\u4E0E\u4E3B\u7EBF\u3002' }) })] }) })] }));
};
