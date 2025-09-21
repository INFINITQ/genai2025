import React, { useState, useRef, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { db, functions } from "../firebaseConfig"; 
import { doc, onSnapshot, Timestamp, DocumentData } from "firebase/firestore"; 
import { httpsCallable } from "firebase/functions";
import { useAuth } from "../components/context/AuthContext"; 

interface ChatMessage {
  type: 'user' | 'ai';
  text: string; 
  timestamp: Timestamp; 
}

const ChatPage: React.FC = () => {
  const { docId } = useParams<{ docId?: string }>();
  const navigate = useNavigate();
  const { isLoggedIn, loading: authLoading } = useAuth();
  
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [docData, setDocData] = useState<DocumentData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [newMessage, setNewMessage] = useState('');
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !isLoggedIn) {
      navigate('/login');
    }
  }, [isLoggedIn, authLoading, navigate]);

  useEffect(() => {
    console.log("ChatPage useEffect triggered with docId:", docId);
    if (!docId) {
      console.log("No docId provided, setting loading to false");
      setIsLoading(false);
      return;
    }

    console.log("Setting up document listener for docId:", docId);
    const docRef = doc(db, "analyses", docId);
    
    const unsubscribe = onSnapshot(docRef, (docSnap) => {
      console.log("Document snapshot received:", docSnap.exists());
      if (docSnap.exists()) {
        const data = docSnap.data();
        console.log("Document data:", data);
        setDocData(data); 
        setChatMessages(data.chatHistory || []); 
      } else {
        console.error("Document not found for docId:", docId);
      }
      setIsLoading(false);
    }, (error) => {
      console.error("Error listening to document:", error);
      setIsLoading(false);
    });

    return () => {
      console.log("Unsubscribing from document listener");
      unsubscribe();
    };
  }, [docId]); 

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };
  useEffect(() => {
    scrollToBottom();
  }, [chatMessages]);


  const handleSendMessage = async () => {
    const userMessageText = newMessage.trim();
    if (!userMessageText || !docId || isSendingMessage) return;

    setNewMessage('');
    setIsSendingMessage(true);

    try {
      const chatWithDocument = httpsCallable(functions, 'chatWithDocument');
      await chatWithDocument({
        docId: docId,
        userMessage: userMessageText
      });
    } catch (error) {
      console.error("Error sending chat message:", error);
      // Show error message to user
      alert("Failed to send message. Please try again.");
    } finally {
      setIsSendingMessage(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Show loading state while checking authentication
  if (authLoading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        <p className="ml-4 text-gray-600">Loading...</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        <p className="ml-4 text-gray-600">Loading document...</p>
      </div>
    );
  }

  if (!docData) {
    return (
      <div className="h-screen flex flex-col items-center justify-center">
        <p className="text-2xl text-red-600 mb-4">Document Not Found</p>
        <Link to="/dashboard" className="text-blue-600 hover:text-blue-800">
          &larr; Back to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col">
      {/* Header */}
      <div className="bg-white shadow-sm border-b px-6 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Link to="/dashboard" className="text-gray-500 hover:text-gray-700">
            <i className="fas fa-arrow-left mr-2"></i>
            Back to Dashboard
          </Link>
          <div className="text-lg font-semibold text-gray-800">
            {docData.fileName || `Chat for Doc ${docId}`}
          </div>
        </div>
        <div className="text-2xl font-bold text-blue-600 flex items-center">
          <i className="fas fa-scale-balanced mr-2"></i>
          <span>LegiSafe</span>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Document Viewer - Left Panel */}
        <div className="w-1/2 bg-gray-50 border-r overflow-y-auto">
          <div className="h-full flex flex-col">
            <div className="bg-white p-4 border-b sticky top-0">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold text-gray-800">{docData.fileName}</h3>
                <span className="text-xs text-gray-500">
                  {docData.createdAt?.toDate?.()?.toLocaleDateString() || 'Unknown date'}
                </span>
              </div>
              <div className="flex items-center space-x-4">
                <div className="flex items-center">
                  <span className="text-sm text-gray-600 mr-2">Risk Score:</span>
                  <div className="flex items-center">
                    <div className="w-20 bg-gray-200 rounded-full h-2 mr-2">
                      <div 
                        className={`h-2 rounded-full transition-all duration-500 ${
                          docData.riskScore > 75 ? 'bg-red-500' :
                          docData.riskScore > 40 ? 'bg-yellow-500' : 'bg-green-500'
                        }`}
                        style={{ width: `${docData.riskScore}%` }}
                      ></div>
                    </div>
                    <span className={`font-bold text-sm ${
                      docData.riskScore > 75 ? 'text-red-600' :
                      docData.riskScore > 40 ? 'text-yellow-600' : 'text-green-600'
                    }`}>
                      {docData.riskScore}/100
                    </span>
                  </div>
                </div>
                <div className="text-sm text-gray-600">
                  {docData.riskClauses?.length || 0} risk clauses
                </div>
              </div>
            </div>
            <div className="flex-1 p-6">
              <div className="space-y-6">
                {/* AI Summary Card */}
                <div className="bg-white rounded-lg shadow-sm p-6 border">
                  <div className="flex items-center mb-4">
                    <i className="fas fa-robot text-blue-500 mr-2"></i>
                    <h4 className="font-semibold text-xl">AI Analysis Summary</h4>
                  </div>
                  <p className="text-gray-700 leading-relaxed">{docData.summary}</p>
                </div>
                
                {/* Risk Assessment Card */}
                <div className="bg-white rounded-lg shadow-sm p-6 border">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center">
                      <i className="fas fa-shield-alt text-orange-500 mr-2"></i>
                      <h4 className="font-semibold text-xl">Risk Assessment</h4>
                    </div>
                    <div className="flex space-x-2">
                      <span className="px-2 py-1 bg-red-100 text-red-700 text-xs rounded-full">
                        High: {docData.riskClauses?.filter((c: any) => c.riskLevel.toLowerCase() === 'high').length || 0}
                      </span>
                      <span className="px-2 py-1 bg-yellow-100 text-yellow-700 text-xs rounded-full">
                        Medium: {docData.riskClauses?.filter((c: any) => c.riskLevel.toLowerCase() === 'medium').length || 0}
                      </span>
                    </div>
                  </div>
                  
                  {docData.riskClauses && docData.riskClauses.length > 0 ? (
                    <div className="space-y-3">
                      {docData.riskClauses.map((clause: any, index: number) => (
                        <div key={index} className={`p-4 rounded-lg border-l-4 ${
                          clause.riskLevel.toLowerCase() === 'high' ? 'bg-red-50 border-red-400' :
                          clause.riskLevel.toLowerCase() === 'medium' ? 'bg-yellow-50 border-yellow-400' : 'bg-gray-50 border-gray-400'
                        }`}>
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center mb-2">
                                <i className={`fas fa-exclamation-triangle mr-2 ${
                                  clause.riskLevel.toLowerCase() === 'high' ? 'text-red-600' :
                                  clause.riskLevel.toLowerCase() === 'medium' ? 'text-yellow-600' : 'text-gray-600'
                                }`}></i>
                                <h5 className="font-semibold text-gray-800">{clause.clauseTitle}</h5>
                                <span className={`ml-2 px-2 py-1 text-xs rounded-full ${
                                  clause.riskLevel.toLowerCase() === 'high' ? 'bg-red-200 text-red-800' :
                                  clause.riskLevel.toLowerCase() === 'medium' ? 'bg-yellow-200 text-yellow-800' : 'bg-gray-200 text-gray-800'
                                }`}>
                                  {clause.riskLevel} Risk
                                </span>
                              </div>
                              <p className="text-sm text-gray-700 mb-2">
                                <strong>Explanation:</strong> {clause.explanation}
                              </p>
                              <p className="text-sm text-gray-600">
                                <strong>Reasoning:</strong> {clause.reasoning}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <i className="fas fa-check-circle text-green-500 text-4xl mb-2"></i>
                      <p className="text-gray-500">No significant risks identified</p>
                    </div>
                  )}
                </div>

                {/* Document Text Card */}
                <div className="bg-white rounded-lg shadow-sm p-6 border">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center">
                      <i className="fas fa-file-alt text-gray-500 mr-2"></i>
                      <h4 className="font-semibold text-xl">Document Text</h4>
                    </div>
                    <button 
                      onClick={() => {
                        const textArea = document.createElement('textarea');
                        textArea.value = docData.originalText;
                        document.body.appendChild(textArea);
                        textArea.select();
                        document.execCommand('copy');
                        document.body.removeChild(textArea);
                        alert('Document text copied to clipboard!');
                      }}
                      className="text-sm text-blue-600 hover:text-blue-800 flex items-center"
                    >
                      <i className="fas fa-copy mr-1"></i>
                      Copy Text
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto">
                    <pre className="text-xs text-gray-600 whitespace-pre-wrap bg-gray-50 p-4 rounded border">
                      {docData.originalText}
                    </pre>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Chat Interface - Right Panel */}
        <div className="w-1/2 flex flex-col">
          <div className="bg-white p-4 border-b">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-gray-800">Legal AI Assistant</h3>
                <p className="text-sm text-gray-600">Ask questions about your document</p>
              </div>
              <div className="flex space-x-2">
                <button
                  onClick={() => setNewMessage("What are the main risks in this document?")}
                  className="text-xs bg-blue-50 text-blue-600 px-2 py-1 rounded hover:bg-blue-100 transition-colors"
                >
                  Quick Risk
                </button>
                <button
                  onClick={() => setNewMessage("Can you explain the key clauses?")}
                  className="text-xs bg-green-50 text-green-600 px-2 py-1 rounded hover:bg-green-100 transition-colors"
                >
                  Explain Clauses
                </button>
              </div>
            </div>
          </div>
          
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {chatMessages.length === 0 ? (
              <div className="text-center py-8">
                <i className="fas fa-comments text-gray-300 text-4xl mb-4"></i>
                <h4 className="text-lg font-semibold text-gray-600 mb-2">Start a conversation</h4>
                <p className="text-gray-500 mb-4">Ask me anything about your document analysis</p>
                <div className="grid grid-cols-1 gap-2 max-w-sm mx-auto">
                  <button
                    onClick={() => setNewMessage("What are the main risks in this document?")}
                    className="text-left p-3 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                  >
                    <i className="fas fa-exclamation-triangle text-blue-500 mr-2"></i>
                    What are the main risks?
                  </button>
                  <button
                    onClick={() => setNewMessage("Can you summarize the key points?")}
                    className="text-left p-3 bg-green-50 hover:bg-green-100 rounded-lg transition-colors"
                  >
                    <i className="fas fa-list text-green-500 mr-2"></i>
                    Summarize key points
                  </button>
                  <button
                    onClick={() => setNewMessage("What should I be careful about?")}
                    className="text-left p-3 bg-yellow-50 hover:bg-yellow-100 rounded-lg transition-colors"
                  >
                    <i className="fas fa-shield-alt text-yellow-500 mr-2"></i>
                    What should I be careful about?
                  </button>
                </div>
              </div>
            ) : (
              chatMessages.map((message, index) => (
                <div
                  key={index}
                  className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`max-w-xs lg:max-w-md ${message.type === 'user' ? 'order-2' : 'order-1'}`}>
                    {message.type === 'ai' && (
                      <div className="flex items-center mb-1">
                        <i className="fas fa-robot text-blue-500 mr-2"></i>
                        <span className="text-xs text-gray-500">LegiSafe AI</span>
                      </div>
                    )}
                    <div
                      className={`px-4 py-3 rounded-lg ${
                        message.type === 'user'
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-100 text-gray-800 border'
                      }`}
                    >
                      <p className="text-sm whitespace-pre-wrap leading-relaxed">{message.text}</p>
                      <p className={`text-xs mt-2 ${
                        message.type === 'user' ? 'text-blue-100' : 'text-gray-500'
                      }`}>
                        {message.timestamp?.toDate().toLocaleTimeString([], { 
                          hour: '2-digit', 
                          minute: '2-digit' 
                        })}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>
          
          {/* Input */}
          <div className="p-4 border-t bg-white">
            <div className="flex space-x-2">
              <div className="flex-1 relative">
                <textarea
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder="Ask about clauses, risks, or request explanations..."
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                  rows={2}
                />
                <div className="absolute bottom-2 right-2 text-xs text-gray-400">
                  {newMessage.length}/500
                </div>
              </div>
              <button
                onClick={handleSendMessage}
                disabled={isSendingMessage || !newMessage.trim()}
                className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
              >
                {isSendingMessage ? (
                  <i className="fas fa-spinner fa-spin"></i>
                ) : (
                  <i className="fas fa-paper-plane"></i>
                )}
              </button>
            </div>
            <div className="mt-2 flex space-x-2">
              <button
                onClick={() => setNewMessage("What are the termination clauses?")}
                className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded hover:bg-gray-200 transition-colors"
              >
                Termination
              </button>
              <button
                onClick={() => setNewMessage("What are the payment terms?")}
                className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded hover:bg-gray-200 transition-colors"
              >
                Payment
              </button>
              <button
                onClick={() => setNewMessage("What are the liability clauses?")}
                className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded hover:bg-gray-200 transition-colors"
              >
                Liability
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatPage;
