import React from 'react';
import { ChatMessageList, type ChatMessageListProps } from './ChatMessageList';

export type GroupMessageListProps = Omit<ChatMessageListProps, 'chatType'>;

export const GroupMessageList = React.memo(function GroupMessageList(
  props: GroupMessageListProps
) {
  return <ChatMessageList {...props} chatType="group" />;
});
