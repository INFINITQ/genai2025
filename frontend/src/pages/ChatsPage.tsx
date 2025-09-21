import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../firebaseConfig';
import { collection, query, where, limit, getDocs, DocumentData } from 'firebase/firestore';
import { useAuth } from '../components/context/AuthContext';

interface DocumentAnalysis extends DocumentData {
  id: string;
  fileName: string;
  riskScore: number;
  createdAt: any;
  summary: string;
  riskClauses: any[];
  chatHistory: any[];
}

const ChatsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isLoggedIn, loading: authLoading, logout } = useAuth();
  const [documents, setDocuments] = useState<DocumentAnalysis[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !isLoggedIn) {
      navigate('/login');
    }
  }, [isLoggedIn, authLoading, navigate]);

  // Fetch documents with chat history
  useEffect(() => {
    if (!user) return;

    const fetchDocuments = async () => {
      try {
        setIsLoading(true);
        const analysesRef = collection(db, "analyses");
        const q = query(
          analysesRef,
          where("owner", "==", user.uid),
          limit(100) // Get more documents to sort in memory
        );
        
        const querySnapshot = await getDocs(q);
        const docs: DocumentAnalysis[] = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        } as DocumentAnalysis));

        // Sort by createdAt in memory while index is building
        docs.sort((a, b) => {
          const aTime = a.createdAt?.toDate?.() || new Date(0);
          const bTime = b.createdAt?.toDate?.() || new Date(0);
          return bTime.getTime() - aTime.getTime(); // Descending order
        });

        // Filter documents that have chat history
        const docsWithChats = docs.filter(doc => doc.chatHistory && doc.chatHistory.length > 0);
        setDocuments(docsWithChats);
      } catch (error) {
        console.error('Error fetching documents:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchDocuments();
  }, [user]);

  // const getRiskLevel = (score: number) => {
  //   if (score <= 40) return 'low';
  //   if (score <= 75) return 'medium';
  //   return 'high';
  // };

  const getRiskColor = (score: number) => {
    if (score <= 40) return 'text-green-600 bg-green-100';
    if (score <= 75) return 'text-yellow-600 bg-yellow-100';
    return 'text-red-600 bg-red-100';
  };

  const getLastMessage = (chatHistory: any[]) => {
    if (!chatHistory || chatHistory.length === 0) return 'No messages yet';
    const lastMessage = chatHistory[chatHistory.length - 1];
    return lastMessage.text.length > 100 
      ? lastMessage.text.substring(0, 100) + '...'
      : lastMessage.text;
  };

  const getMessageCount = (chatHistory: any[]) => {
    if (!chatHistory) return 0;
    return chatHistory.filter(msg => msg.type === 'user').length;
  };

  if (authLoading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        <p className="ml-4 text-gray-600">Loading...</p>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="w-64 bg-white shadow-md flex flex-col">
        <div className="p-4 border-b">
          <Link
            to="/"
            className="text-xl font-bold text-blue-600 flex items-center hover:text-blue-700"
          >
            <i className="fas fa-scale-balanced mr-2"></i>
            <span>LegiSafe</span>
          </Link>
        </div>

        <nav className="p-4 flex-1">
          <ul className="space-y-2">
            <li>
              <Link
                to="/"
                className="sidebar-item flex items-center p-3 text-gray-600 hover:bg-gray-50 rounded-lg w-full text-left transition-colors"
              >
                <i className="fas fa-home mr-3"></i>
                <span>Home</span>
              </Link>
            </li>

            <li>
              <Link
                to="/dashboard"
                className="sidebar-item flex items-center p-3 text-gray-600 hover:bg-gray-50 rounded-lg w-full text-left transition-colors"
              >
                <i className="fas fa-tachometer-alt mr-3"></i>
                <span>Dashboard</span>
              </Link>
            </li>

            <li>
              <Link
                to="/documents"
                className="sidebar-item flex items-center p-3 text-gray-600 hover:bg-gray-50 rounded-lg w-full text-left transition-colors"
              >
                <i className="fas fa-file-alt mr-3"></i>
                <span>Documents</span>
              </Link>
            </li>

            <li>
              <Link
                to="/chats"
                className="sidebar-item flex items-center p-3 text-blue-600 bg-blue-50 rounded-lg w-full text-left transition-colors"
              >
                <i className="fas fa-comments mr-3"></i>
                <span>Chats</span>
              </Link>
            </li>

            <li>
              <Link
                to="/analytics"
                className="sidebar-item flex items-center p-3 text-gray-600 hover:bg-gray-50 rounded-lg w-full text-left transition-colors"
              >
                <i className="fas fa-chart-line mr-3"></i>
                <span>Analytics</span>
              </Link>
            </li>

            <li>
              <Link
                to="/settings"
                className="sidebar-item flex items-center p-3 text-gray-600 hover:bg-gray-50 rounded-lg w-full text-left transition-colors"
              >
                <i className="fas fa-cog mr-3"></i>
                <span>Settings</span>
              </Link>
            </li>
          </ul>
        </nav>

        {/* Logout Button */}
        <div className="p-4 border-t">
          <button
            onClick={logout}
            className="w-full flex items-center p-3 text-gray-600 hover:bg-red-50 hover:text-red-600 rounded-lg transition-colors"
          >
            <i className="fas fa-sign-out-alt mr-3"></i>
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-6">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-2xl font-bold mb-2">Chat Sessions</h1>
            <p className="text-gray-600">
              Continue conversations about your analyzed documents.
            </p>
          </div>
          <Link
            to="/dashboard"
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center"
          >
            <i className="fas fa-plus mr-2"></i>
            Upload New Document
          </Link>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            <p className="ml-4 text-gray-600">Loading chats...</p>
          </div>
        ) : documents.length === 0 ? (
          <div className="text-center py-12">
            <i className="fas fa-comments text-gray-400 text-6xl mb-4"></i>
            <h3 className="text-xl font-semibold text-gray-600 mb-2">No chat sessions yet</h3>
            <p className="text-gray-500 mb-4">
              Upload and analyze a document to start chatting with our AI assistant.
            </p>
            <Link
              to="/dashboard"
              className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <i className="fas fa-plus mr-2"></i>
              Upload Your First Document
            </Link>
          </div>
        ) : (
          <div className="grid gap-6">
            {documents.map((doc) => (
              <div key={doc.id} className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex-1">
                    <div className="flex items-center mb-2">
                      <h3 className="text-lg font-semibold text-gray-800 mr-3">{doc.fileName}</h3>
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${getRiskColor(doc.riskScore)}`}>
                        {doc.riskScore}/100 Risk
                      </span>
                    </div>
                    <p className="text-gray-600 text-sm mb-2">
                      Uploaded: {doc.createdAt?.toDate?.()?.toLocaleDateString() || 'Unknown date'}
                    </p>
                    <p className="text-gray-700 text-sm line-clamp-2 mb-3">{doc.summary}</p>
                  </div>
                </div>
                
                <div className="border-t pt-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center text-sm text-gray-500">
                      <i className="fas fa-comments mr-2"></i>
                      <span>{getMessageCount(doc.chatHistory)} messages</span>
                    </div>
                    <div className="text-sm text-gray-500">
                      Last activity: {doc.chatHistory && doc.chatHistory.length > 0 
                        ? doc.chatHistory[doc.chatHistory.length - 1].timestamp?.toDate?.()?.toLocaleDateString() || 'Unknown'
                        : 'No activity'
                      }
                    </div>
                  </div>
                  
                  <div className="bg-gray-50 rounded-lg p-3 mb-4">
                    <p className="text-sm text-gray-600">
                      <strong>Last message:</strong> {getLastMessage(doc.chatHistory)}
                    </p>
                  </div>
                  
                  <div className="flex space-x-2">
                    <button
                      onClick={() => navigate(`/chat/${doc.id}`)}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
                    >
                      <i className="fas fa-comments mr-2"></i>
                      Continue Chat
                    </button>
                    <button
                      onClick={() => navigate(`/chat/${doc.id}`)}
                      className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors text-sm"
                    >
                      <i className="fas fa-eye mr-2"></i>
                      View Analysis
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default ChatsPage;
