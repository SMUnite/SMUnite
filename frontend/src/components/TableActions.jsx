import React from 'react';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';

export const ViewBtn = ({ onClick }) => (
  <button className="action-btn" title="View" onClick={onClick}>
    <VisibilityOutlinedIcon sx={{ fontSize: 16 }} />
  </button>
);

export const EditBtn = ({ onClick }) => (
  <button className="action-btn" title="Edit" onClick={onClick}>
    <EditOutlinedIcon sx={{ fontSize: 16 }} />
  </button>
);

export const DeleteBtn = ({ onClick }) => (
  <button className="action-btn danger" title="Delete" onClick={onClick}>
    <DeleteForeverOutlinedIcon sx={{ fontSize: 16 }} />
  </button>
);

export const DownloadBtn = ({ onClick }) => (
  <button className="action-btn" title="Download" onClick={onClick}>
    <FileDownloadOutlinedIcon sx={{ fontSize: 16 }} />
  </button>
);
