import styled from "@emotion/styled";
import { theme } from "../../../../common/styles/theme";

export const Surface = styled.div`
  flex: 1;
  min-height: 100%;
  color: ${theme.colors.gray[900]};
  background: ${theme.colors.gray[100]};
  font-family: ${theme.fontFamily.primary};
  display: flex;
  flex-direction: column;
`;
export const Header = styled.div`
  position: sticky;
  top: 0;
  z-index: 2;
  background: ${theme.colors.gray[0]};
`;
export const Content = styled.section`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 20px;
`;
export const Summary = styled.h1`
  margin: 0;
  ${theme.typography.heading2};
`;
export const Note = styled.p`
  margin: 0;
  color: ${theme.colors.gray[700]};
  ${theme.typography.body2};
`;
export const Card = styled.article`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 20px;
  border-radius: 20px;
  background: ${theme.colors.gray[0]};
`;
export const CardTitle = styled.div`
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 12px;
  h2 {
    margin: 0;
    ${theme.typography.heading2};
    overflow-wrap: anywhere;
  }
  p {
    margin: 4px 0 0;
    ${theme.typography.body2};
    color: ${theme.colors.gray[700]};
    overflow-wrap: anywhere;
  }
`;
export const Remove = styled.button`
  flex-shrink: 0;
  min-height: 36px;
  padding: 0 8px;
  border: 1px solid ${theme.colors.gray[200]};
  border-radius: 12px;
  background: ${theme.colors.gray[0]};
  color: ${theme.colors.gray[700]};
  ${theme.typography.body2};
  cursor: pointer;
  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;
export const Details = styled.dl`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 4px 12px;
  border-top: 1px solid ${theme.colors.gray[200]};
  padding-top: 12px;
  margin: 0;
  ${theme.typography.body2};
  dt {
    color: ${theme.colors.gray[700]};
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
`;
export const Feedback = styled.p`
  margin: 0;
  ${theme.typography.body2};
  color: ${theme.colors.red};
`;
export const Empty = styled.div`
  padding: 48px 20px;
  text-align: center;
  ${theme.typography.body1};
  color: ${theme.colors.gray[700]};
`;
export const Footer = styled.div`
  margin-top: auto;
  padding: 20px;
  background: ${theme.colors.gray[0]};
`;
