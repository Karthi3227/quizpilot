/** Format: see knowledge/index.ts. */
export const APPLIED = `
= Deep Learning
# Networks
artificial neural network | neural network; ANN; neural networks | | B | gloss | Model inspired by the brain, made of layers of connected neurons or nodes: an input layer, one or more hidden layers and an output layer.
perceptron | single-layer perceptron | supervised learning algorithm; classification algorithm | B | wiki:Perceptron | Simplest neural network: a single artificial neuron that computes a weighted sum of inputs and applies a step function. Can only learn linearly separable patterns, so it cannot solve XOR.
multilayer perceptron | MLP; feedforward neural network; feed-forward network | neural network architecture | B | wiki:Multilayer_perceptron | Fully connected feedforward network with one or more hidden layers and non-linear activations. Can learn patterns that are not linearly separable, such as XOR.
hidden layer | hidden layers | neural network layer | B | gloss | Layer between the input layer and the output layer, where intermediate features are computed.
convolutional neural network | CNN; ConvNet; convolutional neural networks; convolutional network | neural network architecture | B | gloss | Deep network with convolutional layers that slide filters over the input to detect local spatial patterns. Best suited to images and grid-like data.
recurrent neural network | RNN; recurrent neural networks | neural network architecture | B | gloss | Network with loops that pass a hidden state from one time step to the next, giving it memory of earlier inputs. Suited to sequential data such as text, speech and time series.
long short-term memory | LSTM; LSTMs | neural network architecture | I | gloss | Recurrent network cell with input, forget and output gates and a cell state. Designed to learn long-term dependencies and avoid the vanishing gradient problem of plain RNNs.
gated recurrent unit | GRU | neural network architecture | I | wiki:Gated_recurrent_unit | Simplified recurrent cell with only update and reset gates, so it has fewer parameters than an LSTM.
autoencoder | autoencoders | neural network architecture; unsupervised learning algorithm; dimensionality reduction technique | I | wiki:Autoencoder | Network trained to reconstruct its own input. An encoder compresses the data into a small latent code or bottleneck and a decoder rebuilds it. Used for compression, denoising and anomaly detection.
residual network | ResNet; residual connection; skip connection; skip connections | neural network architecture; cnn architecture | I | wiki:Residual_neural_network | Very deep network whose skip connections add a layer's input to its output, so gradients flow easily and very deep models can be trained.
# Activation functions
activation function | activation functions | | B | gloss | Function applied to a neuron's weighted sum to introduce non-linearity, which lets the network learn complex relationships. Without it, stacked layers behave like one linear layer.
ReLU | rectified linear unit | activation function | B | gloss | Returns zero for negative inputs and the input itself for positive inputs: max(0, x). Cheap to compute, the usual default for hidden layers, and helps against vanishing gradients.
sigmoid | sigmoid function; logistic function | activation function | B | gloss | S-shaped function that squashes any real number into the range 0 to 1. Used in the output layer for binary classification probabilities. Can cause vanishing gradients.
tanh | hyperbolic tangent | activation function | I | wiki:Activation_function | S-shaped, zero-centered function with outputs in the range −1 to 1.
softmax | softmax function | activation function | B | gloss | Converts a vector of scores or logits into probabilities that are positive and sum to 1. Used in the output layer for multi-class classification.
leaky ReLU | LeakyReLU | activation function | I | wiki:Rectifier_(neural_networks) | Variant of ReLU with a small non-zero slope for negative inputs, which prevents the dying ReLU problem of neurons stuck at zero.
# Training
backpropagation | backprop; back propagation; back-propagation | training algorithm | B | gloss | Algorithm that computes the gradient of the loss with respect to every weight by applying the chain rule backwards from the output layer to the input layer, so the weights can be updated.
forward propagation | forward pass | | B | gloss | Passing input data through the network layer by layer to compute the output or prediction.
gradient descent | | optimization algorithm; optimizer | B | gloss | Iterative optimization algorithm that minimizes the loss by moving the parameters in the direction opposite to the gradient, the direction of steepest descent.
stochastic gradient descent | SGD | optimization algorithm; optimizer | B | gloss | Gradient descent that updates weights using one randomly chosen example, or a small batch, at a time, instead of the full dataset. Faster but noisier updates.
batch gradient descent | full-batch gradient descent | optimization algorithm | I | wiki:Stochastic_gradient_descent | Gradient descent that uses the entire training dataset to compute the gradient for every single update.
mini-batch gradient descent | minibatch gradient descent; mini-batch stochastic gradient descent | optimization algorithm | I | https://d2l.ai/chapter_optimization/minibatch-sgd.html | Gradient descent that updates weights on small subsets of the training data, a compromise between full-batch and single-example updates.
Adam | Adam optimizer; adaptive moment estimation | optimization algorithm; optimizer | I | wiki:Stochastic_gradient_descent | Optimizer that combines momentum with adaptive learning rates for each parameter, using running averages of the gradients and squared gradients.
RMSprop | | optimization algorithm; optimizer | I | wiki:Stochastic_gradient_descent | Optimizer that adapts the learning rate of each parameter by dividing by a running average of recent squared gradients.
momentum | | | I | gloss | Adds a fraction of the previous update to the current one, which speeds up gradient descent and smooths oscillations.
learning rate | | hyperparameter | B | gloss | Hyperparameter that controls the size of the step taken when updating weights. Too high can overshoot or diverge; too low makes training very slow.
epoch | epochs | hyperparameter | B | gloss | One complete pass of the entire training dataset through the model.
batch size | batch | hyperparameter | B | gloss | Number of training examples processed before the model's weights are updated once.
iteration | | | I | gloss | One update of the model's parameters, using a single batch.
loss function | cost function; objective function | | B | gloss | Measures how far a model's predictions are from the true values. Training tries to minimize it.
cross-entropy | cross entropy; cross-entropy loss; log loss; categorical cross-entropy; binary cross-entropy | loss function; classification loss function | I | gloss | Loss for classification that compares predicted probabilities with the true class labels and heavily penalizes confident wrong predictions.
hinge loss | | loss function; classification loss function | I | gloss | Loss used for maximum-margin classification, notably by support vector machines.
vanishing gradient problem | vanishing gradient; vanishing gradients | training problem | I | gloss | Gradients become extremely small as they are propagated back through many layers, so early layers learn very slowly or stop learning. Common with sigmoid or tanh and in plain RNNs.
exploding gradient problem | exploding gradient; exploding gradients | training problem | I | gloss | Gradients grow extremely large during training, making weights unstable. Commonly controlled with gradient clipping.
gradient clipping | | | I | gloss | Limits gradients to a maximum value or norm to prevent exploding gradients.
dropout | | regularization technique | B | gloss | Regularization that randomly turns off or ignores a fraction of neurons during each training step so the network does not rely on particular units. Reduces overfitting. Not applied at inference.
early stopping | | regularization technique | B | gloss | Stops training when performance on the validation set stops improving, before the model starts to overfit.
batch normalization | batch norm; batchnorm | neural network layer | I | gloss | Normalizes the inputs of a layer over each mini-batch, which makes training faster and more stable and allows higher learning rates.
data augmentation | | regularization technique | B | gloss | Creates additional, modified training examples from existing ones, such as rotated, flipped or cropped images. Increases data variety and reduces overfitting.
transfer learning | | | B | gloss | Reuses a model trained on one task as the starting point for a different but related task. Needs less data and training time.

= NLP
# Text processing
natural language processing | NLP | subset of ai | B | wiki:Natural_language_processing | Field of AI that enables computers to understand, interpret and generate human language, as text or speech.
tokenization | tokenisation; tokenizing | text preprocessing step; nlp task | B | wiki:Lexical_analysis | Splitting text into smaller units called tokens, such as words, subwords or characters.
stemming | | text preprocessing step | B | wiki:Stemming | Reduces words to a crude root by chopping off endings with simple rules. The result may not be a real word, such as "studi" for studies.
lemmatization | lemmatisation | text preprocessing step | B | wiki:Lemmatization | Reduces words to their dictionary base form, the lemma, using vocabulary and grammar, such as "better" to "good". The result is always a valid word.
stop words | stopwords; stop word removal; stop-word removal; stopword removal | text preprocessing step | B | wiki:Stop_word | Very common words such as "the", "is" and "and" that carry little meaning and are often removed before analysis.
part-of-speech tagging | POS tagging; part of speech tagging | nlp task | B | wiki:Part-of-speech_tagging | Labels each word in a sentence with its grammatical category, such as noun, verb or adjective.
named entity recognition | NER | nlp task | B | wiki:Named-entity_recognition | Finds and classifies names in text into categories such as persons, organizations, locations and dates.
sentiment analysis | opinion mining | nlp task | B | gloss | Determines the opinion or emotional tone of text, such as positive, negative or neutral, for example in product reviews.
machine translation | | nlp task | B | wiki:Machine_translation | Automatically converts text from one human language into another, such as English to French.
text summarization | automatic summarization; summarization | nlp task | B | wiki:Automatic_summarization | Produces a shorter version of a document that keeps its most important information.
speech recognition | speech-to-text; automatic speech recognition; ASR | nlp task | B | wiki:Speech_recognition | Converts spoken language or audio into written text.
topic modeling | topic modelling; latent Dirichlet allocation | nlp task; unsupervised learning task | I | wiki:Topic_model | Unsupervised discovery of the abstract topics that occur in a collection of documents.
corpus | text corpus; corpora | | B | wiki:Text_corpus | Large, structured collection of texts used to train or evaluate language models.
# Text representation
bag of words | bag-of-words; BoW | text representation | B | gloss | Represents a document by the counts of its words, ignoring grammar and word order.
TF-IDF | term frequency-inverse document frequency; tf idf; tfidf | text representation | B | wiki:Tf-idf | Weights a word by how often it appears in a document, reduced by how common it is across all documents. Highlights words that are important and distinctive for a document.
n-gram | n-grams; ngram; bigram; trigram | text representation | B | gloss | Contiguous sequence of n words or tokens from text. Two words make a bigram and three make a trigram.
word embedding | word embeddings; embedding; embeddings; embedding vector | text representation | B | gloss | Represents words as dense numerical vectors in which words with similar meanings lie close together.
Word2Vec | word2vec | text representation; word embedding method | I | wiki:Word2vec | Shallow neural network that learns word embeddings from context, using the CBOW or skip-gram approach.
GloVe | global vectors | text representation; word embedding method | I | wiki:GloVe | Learns word embeddings from global word-word co-occurrence statistics of a corpus.
skip-gram | skip gram | word embedding method | I | wiki:Word2vec | Word2Vec architecture that predicts the surrounding context words from a given center word.
continuous bag of words | CBOW | word embedding method | I | wiki:Word2vec | Word2Vec architecture that predicts a center word from its surrounding context words.
cosine similarity | | similarity measure | B | wiki:Cosine_similarity | Measures how similar two vectors are by the cosine of the angle between them, regardless of their magnitude. Common for comparing documents and embeddings.
# Language models
language model | language models; language modeling | | B | gloss | Model that estimates the probability of a word or token given the surrounding or previous ones.
sequence-to-sequence | seq2seq; encoder-decoder; sequence-to-sequence model | neural network architecture | I | wiki:Seq2seq | Encoder-decoder model that maps an input sequence to an output sequence, possibly of different length, as in machine translation.
BERT | bidirectional encoder representations from transformers | language model; transformer model; encoder-only model | I | wiki:BERT_(language_model) | Encoder-only transformer from Google, pre-trained by predicting masked words using context from both the left and right directions. Suited to understanding tasks such as classification and question answering.
BLEU | BLEU score; bilingual evaluation understudy | nlp metric; evaluation metric | I | gloss | Metric for machine translation quality that compares n-gram overlap between the output and human reference translations.
perplexity | | nlp metric; evaluation metric | I | gloss | Metric for language models that measures how well they predict text. Lower values are better.

= Generative AI and LLMs
# Foundations
generative AI | generative artificial intelligence; GenAI; generative model; generative models | subset of ai | B | wiki:Generative_artificial_intelligence | AI that creates new content, such as text, images, audio or code, by learning patterns from its training data.
discriminative model | discriminative models; discriminative | | I | gloss | Model that learns the boundary between classes and predicts labels from features, instead of generating new data.
large language model | LLM; LLMs; large language models | | B | gloss | Very large transformer-based neural network trained on huge amounts of text to understand and generate language, typically by predicting the next token.
transformer | transformers; transformer architecture; transformer model | neural network architecture | B | gloss | Neural network architecture based on self-attention that processes all tokens in parallel rather than one by one. Introduced in 2017 in "Attention Is All You Need". The basis of modern LLMs.
self-attention | attention; attention mechanism; self attention | | I | gloss | Mechanism that lets each token weigh the relevance of all other tokens in the sequence when building its representation. Uses queries, keys and values.
multi-head attention | multi-head self-attention; multihead attention | | I | gloss | Runs several attention operations in parallel so the model can focus on different kinds of relationships at the same time.
positional encoding | position embedding; positional encodings; positional embedding | | I | gloss | Adds information about the order or position of tokens, because a transformer processes them in parallel and has no built-in sense of sequence order.
GPT | generative pre-trained transformer; generative pretrained transformer | language model; large language model; transformer model; decoder-only model; generative model | B | wiki:Generative_pre-trained_transformer | Family of decoder-only transformer language models from OpenAI that generate text one token at a time from left to right.
generative adversarial network | GAN; GANs; generative adversarial networks | generative model; neural network architecture | B | gloss | Two networks trained against each other: a generator creates fake data and a discriminator tries to tell fake from real.
generator | | | I | gloss | In a GAN, the network that creates synthetic data from random noise and tries to fool the discriminator.
discriminator | | | I | gloss | In a GAN, the network that judges whether a sample is real or generated.
variational autoencoder | VAE | generative model; neural network architecture | I | wiki:Variational_autoencoder | Generative autoencoder that encodes inputs as probability distributions in a latent space and samples from them to create new data.
diffusion model | diffusion models; stable diffusion | generative model | I | wiki:Diffusion_model | Generates images by learning to reverse a gradual noising process, starting from random noise and removing it step by step.
foundation model | foundation models | | I | gloss | Very large model pre-trained on broad data that can be adapted to many different downstream tasks.
multimodal model | multimodal; multimodal AI | | B | gloss | Model that works with more than one type of data, such as text together with images or audio.
# Using LLMs
token | tokens | | B | gloss | Basic unit of text an LLM reads and generates: a word, part of a word or a character.
context window | context length | | B | gloss | Maximum number of tokens a language model can consider at once, including the prompt and its output.
prompt | prompts | | B | gloss | Input text or instruction given to a generative model to obtain a response.
prompt engineering | | | B | gloss | Designing and refining input instructions to get better, more useful outputs from a generative model without changing its weights.
zero-shot prompting | zero-shot; zero-shot learning; zero shot | prompting technique | B | gloss | Asking a model to perform a task without giving any examples in the prompt.
few-shot prompting | few-shot; few-shot learning; few shot | prompting technique | B | gloss | Including a small number of examples in the prompt to show the model how to respond.
chain-of-thought prompting | chain of thought; chain-of-thought | prompting technique | I | gloss | Prompting a model to explain its reasoning step by step before the final answer, which improves results on multi-step problems.
hallucination | hallucinations | | B | gloss | Output that sounds plausible and confident but is factually incorrect or made up by a generative model.
retrieval-augmented generation | RAG; retrieval augmented generation | | B | gloss | Retrieves relevant documents from an external knowledge source and adds them to the prompt so the model's answer is grounded in up-to-date facts. Reduces hallucinations without retraining.
vector database | vector store; vector databases | | I | wiki:Vector_database | Stores embeddings and finds the most similar ones quickly with nearest-neighbour search. Often used for semantic search in RAG systems.
temperature | | generation setting; hyperparameter | B | gloss | Setting that controls the randomness of generated text. Low values give focused, deterministic output; high values give more varied and creative output.
top-k sampling | top-k | generation setting | I | wiki:Top-p_sampling | Restricts the next token choice to the k most probable tokens.
top-p sampling | nucleus sampling; top-p | generation setting | I | wiki:Top-p_sampling | Samples the next token from the smallest set of tokens whose cumulative probability exceeds p.
pre-training | pretraining; pre-trained | | B | gloss | Initial training of a large model on a huge general dataset before it is adapted to specific tasks.
fine-tuning | fine tuning; finetuning | | B | gloss | Continuing to train a pre-trained model on a smaller, task-specific dataset so it performs better on that task. Updates the model's weights.
LoRA | low-rank adaptation; low rank adaptation | parameter-efficient fine-tuning method | I | gloss | Parameter-efficient fine-tuning that freezes the original weights and trains small low-rank matrices added to them, which greatly reduces memory and compute.
RLHF | reinforcement learning from human feedback | | I | gloss | Aligns a language model with human preferences by training a reward model on human rankings and optimizing the model with reinforcement learning.
quantization | model quantization; quantisation | model compression technique | I | gloss | Stores weights with lower numerical precision, such as 8-bit integers instead of 32-bit floats, so the model is smaller and faster.
knowledge distillation | distillation | model compression technique | I | gloss | Trains a smaller student model to imitate the outputs of a larger teacher model.
prompt injection | | | I | wiki:Prompt_injection | Attack in which malicious instructions hidden in the input make a language model ignore its original instructions.
`;
